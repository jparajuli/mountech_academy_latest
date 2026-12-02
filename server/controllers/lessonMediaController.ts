import { Request, Response } from "express";
import jwt from "jsonwebtoken";
import db from "../db/database.js";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getR2Client, getR2BucketName } from "../utils/r2.js";

// GET /api/lessons/:lessonId/document
export async function getLessonDocumentPreSignedUrl(req: Request, res: Response) {
  const { lessonId } = req.params;
  const user = (req as any).user;
  const email = user.email.trim().toLowerCase();

  try {
    const lesson = db.prepare(`
      SELECT id, course_id, document_key FROM lessons WHERE id = ?
    `).get(Number(lessonId)) as any;

    if (!lesson) {
      return res.status(404).json({ error: "Lesson not found." });
    }

    // Verify enrollment
    const enrollment = db.prepare(`
      SELECT 1 FROM enrollments WHERE email = ? AND courseId = ? AND (payment_status IS NULL OR payment_status != 'pending')
    `).get(email, lesson.course_id);

    if (!enrollment && user.role !== "admin" && user.role !== "instructor") {
      return res.status(403).json({ error: "Access Denied: You must be enrolled in this course to view lesson documents." });
    }

    if (!lesson.document_key) {
      // No document uploaded yet, return fallback
      return res.json({
        url: "/api/download/syllabus",
        isSimulated: true,
        message: "No custom document uploaded for this lesson. Showing the course syllabus as a fallback."
      });
    }

    // Check if Cloudflare R2 is configured
    try {
      const s3 = getR2Client();
      const bucket = getR2BucketName();

      const command = new GetObjectCommand({
        Bucket: bucket,
        Key: lesson.document_key,
      });

      // Expire in 1 hour
      const presignedUrl = await getSignedUrl(s3, command, { expiresIn: 3600 });

      return res.json({
        url: presignedUrl,
        isSimulated: false,
      });
    } catch (r2Error: any) {
      console.warn("[R2 PRESIGN FALLBACK] R2 client is not configured or failed:", r2Error.message);
      // Return a simulated URL with the fallback to maintain standard functionality
      return res.json({
        url: `/api/download/syllabus?lesson=${lessonId}&key=${encodeURIComponent(lesson.document_key)}`,
        isSimulated: true,
        message: "Using simulated document delivery (credentials are empty or misconfigured). Showing syllabus preview."
      });
    }
  } catch (err: any) {
    console.error("[GET LESSON DOCUMENT ERR]", err);
    return res.status(500).json({ error: "Failed to fetch document: " + err.message });
  }
}

// POST /api/lessons/:lessonId/media
// We will receive media uploads via multer (fields: document, video)
export async function uploadLessonMedia(req: Request, res: Response) {
  const { lessonId } = req.params;
  const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;

  try {
    const lesson = db.prepare(`
      SELECT id, course_id, document_key, video_playback_id FROM lessons WHERE id = ?
    `).get(Number(lessonId)) as any;

    if (!lesson) {
      return res.status(404).json({ error: "Lesson not found." });
    }

    let document_key = lesson.document_key;
    let video_playback_id = lesson.video_playback_id;

    const documentFile = files?.document?.[0];
    const videoFile = files?.video?.[0];

    // Handle Document Upload
    if (documentFile) {
      try {
        const s3 = getR2Client();
        const bucket = getR2BucketName();
        const key = `lessons/${lessonId}/documents/${Date.now()}-${documentFile.originalname.replace(/[^a-zA-Z0-9.-]/g, "_")}`;

        await s3.send(new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: documentFile.buffer,
          ContentType: documentFile.mimetype,
        }));

        document_key = key;
        db.prepare(`
          UPDATE lessons SET document_key = ? WHERE id = ?
        `).run(document_key, Number(lessonId));
      } catch (r2Error: any) {
        console.error("🚨 CRITICAL CLOUDFLARE DOCUMENT UPLOAD ERROR 🚨", r2Error.message);
        return res.status(500).json({ error: "Cloudflare Upload Failed: " + r2Error.message });
      }
    }

    // Handle Video Upload & Mux VOD
    if (videoFile) {
      try {
        const s3 = getR2Client();
        const bucket = getR2BucketName();
        const key = `lessons/${lessonId}/videos/${Date.now()}-${videoFile.originalname.replace(/[^a-zA-Z0-9.-]/g, "_")}`;

        // 1. Upload video file to Cloudflare R2
        await s3.send(new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: videoFile.buffer,
          ContentType: videoFile.mimetype,
        }));

        // 2. Generate a Pre-signed URL for Mux to fetch the file
        const getCommand = new GetObjectCommand({
          Bucket: bucket,
          Key: key,
        });
        const videoPreSignedUrl = await getSignedUrl(s3, getCommand, { expiresIn: 7200 }); // 2 hours

        // 3. Trigger Mux Video-on-Demand Transcoding
        const muxTokenId = process.env.MUX_TOKEN_ID;
        const muxTokenSecret = process.env.MUX_TOKEN_SECRET;

        if (!muxTokenId || !muxTokenSecret) {
          throw new Error("Missing MUX_TOKEN_ID or MUX_TOKEN_SECRET credentials.");
        }

        const authHeader = Buffer.from(`${muxTokenId}:${muxTokenSecret}`).toString("base64");
        
        const muxResponse = await fetch("https://api.mux.com/video/v1/assets", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Basic ${authHeader}`,
          },
          body: JSON.stringify({
            input: [{ url: videoPreSignedUrl }],
            playback_policy: ["signed"],
          }),
        });

        if (!muxResponse.ok) {
          const errorText = await muxResponse.text();
          throw new Error(`Mux API rejected request: ${errorText}`);
        }

        const muxData = await muxResponse.json() as any;
        video_playback_id = muxData?.data?.playback_ids?.[0]?.id;

        if (!video_playback_id) {
          throw new Error("No playback ID returned from Mux Asset API.");
        }

        db.prepare(`
          UPDATE lessons SET video_playback_id = ? WHERE id = ?
        `).run(video_playback_id, Number(lessonId));

      } catch (videoError: any) {
        console.error("🚨 CRITICAL MUX/R2 VIDEO UPLOAD ERROR 🚨", videoError.message);
        return res.status(500).json({ error: "Video Pipeline Failed: " + videoError.message });
      }
    }

    return res.json({
      success: true,
      document_key,
      video_playback_id,
      message: "Media files uploaded and processed successfully."
    });

  } catch (err: any) {
    console.error("[UPLOAD LESSON MEDIA ERR]", err);
    return res.status(500).json({ error: "Failed to upload lesson media: " + err.message });
  }
}

// GET /api/lessons/:lessonId/video-token
export async function getLessonVideoToken(req: Request, res: Response) {
  const { lessonId } = req.params;
  const user = (req as any).user;
  const email = user.email.trim().toLowerCase();

  try {
    const lesson = db.prepare(`
      SELECT id, course_id, video_playback_id FROM lessons WHERE id = ?
    `).get(Number(lessonId)) as any;

    if (!lesson) {
      return res.status(404).json({ error: "Lesson not found." });
    }

    // Verify enrollment
    const enrollment = db.prepare(`
      SELECT 1 FROM enrollments WHERE email = ? AND courseId = ? AND (payment_status IS NULL OR payment_status != 'pending')
    `).get(email, lesson.course_id);

    if (!enrollment && user.role !== "admin" && user.role !== "instructor") {
      return res.status(403).json({ error: "Access Denied: You must be enrolled in this course to view lesson videos." });
    }

    if (!lesson.video_playback_id) {
      return res.status(404).json({ error: "No video available for this lesson." });
    }

    const signingKeyId = process.env.MUX_PLAYBACK_SIGNING_KEY;
    const privateKeyB64 = process.env.MUX_PLAYBACK_SIGNING_PRIVATE_KEY;

    if (!signingKeyId || !privateKeyB64) {
      // Simulate/Fallback HLS URL (e.g. standard mock playback token)
      return res.json({
        playbackToken: "mock-playback-token",
        videoUrl: "https://stream.mux.com/v69ElvO9S00hF4g36427v01W7702g7G776.m3u8", // Real working Mux preview stream for demo!
        isSimulated: true,
      });
    }

    try {
      const privateKey = Buffer.from(privateKeyB64, "base64").toString("utf8");

      const payload = {
        sub: lesson.video_playback_id,
        aud: "v", // Video audience
        exp: Math.floor(Date.now() / 1000) + 3600, // 1 hour
        kid: signingKeyId,
      };

      const token = jwt.sign(payload, privateKey, {
        algorithm: "RS256",
        keyid: signingKeyId,
      });

      return res.json({
        playbackToken: token,
        playbackId: lesson.video_playback_id,
        isSimulated: false,
      });
    } catch (signError: any) {
      console.error("[MUX VIDEO TOKEN SIGN ERR]", signError);
      return res.json({
        playbackToken: "mock-playback-token",
        videoUrl: "https://stream.mux.com/v69ElvO9S00hF4g36427v01W7702g7G776.m3u8",
        isSimulated: true,
        message: "Failed to sign Mux Playback token. Using default video stream.",
      });
    }
  } catch (err: any) {
    console.error("[GET LESSON VIDEO TOKEN ERR]", err);
    return res.status(500).json({ error: "Failed to retrieve video token: " + err.message });
  }
}

// POST /api/lessons/:lessonId/presigned-urls
export async function requestPresignedUrls(req: Request, res: Response) {
  const { lessonId } = req.params;
  const { document, video } = req.body;

  try {
    const lesson = db.prepare(`
      SELECT id FROM lessons WHERE id = ?
    `).get(Number(lessonId)) as any;

    if (!lesson) {
      return res.status(404).json({ error: "Lesson not found." });
    }

    const s3 = getR2Client();
    const bucket = getR2BucketName();
    const result: any = {};

    if (document) {
      const cleanName = document.fileName.replace(/[^a-zA-Z0-9.-]/g, "_");
      const key = `lessons/${lessonId}/documents/${Date.now()}-${cleanName}`;
      const command = new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        ContentType: document.fileType,
      });
      const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 3600 });
      result.document = { uploadUrl, key };
    }

    if (video) {
      const cleanName = video.fileName.replace(/[^a-zA-Z0-9.-]/g, "_");
      const key = `lessons/${lessonId}/videos/${Date.now()}-${cleanName}`;
      const command = new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        ContentType: video.fileType,
      });
      const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 3600 });
      result.video = { uploadUrl, key };
    }

    return res.json({ success: true, ...result });
  } catch (err: any) {
    console.error("[REQUEST PRESIGNED URLS ERR]", err);
    return res.status(500).json({ error: "Failed to request pre-signed upload URLs: " + err.message });
  }
}

// POST /api/lessons/:lessonId/finalize-media
export async function finalizeLessonMedia(req: Request, res: Response) {
  const { lessonId } = req.params;
  const { documentKey, videoKey } = req.body;

  try {
    const lesson = db.prepare(`
      SELECT id, course_id, document_key, video_playback_id FROM lessons WHERE id = ?
    `).get(Number(lessonId)) as any;

    if (!lesson) {
      return res.status(404).json({ error: "Lesson not found." });
    }

    let document_key = lesson.document_key;
    let video_playback_id = lesson.video_playback_id;

    if (documentKey) {
      document_key = documentKey;
      db.prepare(`
        UPDATE lessons SET document_key = ? WHERE id = ?
      `).run(document_key, Number(lessonId));
    }

    if (videoKey) {
      try {
        const s3 = getR2Client();
        const bucket = getR2BucketName();

        // 1. Generate a Pre-signed GET URL for Mux to download the transcoded video file
        const getCommand = new GetObjectCommand({
          Bucket: bucket,
          Key: videoKey,
        });
        const videoPreSignedUrl = await getSignedUrl(s3, getCommand, { expiresIn: 7200 }); // 2 hours

        // 2. Trigger Mux Video-on-Demand Transcoding
        const muxTokenId = process.env.MUX_TOKEN_ID;
        const muxTokenSecret = process.env.MUX_TOKEN_SECRET;

        if (!muxTokenId || !muxTokenSecret) {
          throw new Error("Missing MUX_TOKEN_ID or MUX_TOKEN_SECRET credentials.");
        }

        const authHeader = Buffer.from(`${muxTokenId}:${muxTokenSecret}`).toString("base64");
        
        const muxResponse = await fetch("https://api.mux.com/video/v1/assets", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Basic ${authHeader}`,
          },
          body: JSON.stringify({
            input: [{ url: videoPreSignedUrl }],
            playback_policy: ["signed"],
          }),
        });

        if (!muxResponse.ok) {
          const errorText = await muxResponse.text();
          throw new Error(`Mux API rejected request: ${errorText}`);
        }

        const muxData = await muxResponse.json() as any;
        video_playback_id = muxData?.data?.playback_ids?.[0]?.id;

        if (!video_playback_id) {
          throw new Error("No playback ID returned from Mux Asset API.");
        }

        db.prepare(`
          UPDATE lessons SET video_playback_id = ? WHERE id = ?
        `).run(video_playback_id, Number(lessonId));

      } catch (videoError: any) {
        console.error("🚨 CRITICAL MUX/R2 FINALIZATION VIDEO UPLOAD ERROR 🚨", videoError.message);
        return res.status(500).json({ error: "Video Pipeline Finalization Failed: " + videoError.message });
      }
    }

    return res.json({
      success: true,
      document_key,
      video_playback_id,
      message: "Media files finalized and processing pipeline initiated successfully."
    });
  } catch (err: any) {
    console.error("[FINALIZE LESSON MEDIA ERR]", err);
    return res.status(500).json({ error: "Failed to finalize lesson media: " + err.message });
  }
}
