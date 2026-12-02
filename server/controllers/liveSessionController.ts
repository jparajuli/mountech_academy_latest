import { Request, Response } from "express";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import db from "../db/database.js";

// Phase 2: Live Session Controllers
export function createLiveSession(req: Request, res: Response) {
  const { courseId } = req.params;
  const { title, start_time, end_time, scheduled_start_time, is_live_scheduled } = req.body;

  try {
    const course = db.prepare("SELECT title FROM courses WHERE id = ?").get(courseId) as { title: string } | undefined;
    if (!course) {
      return res.status(404).json({ error: "Course not found" });
    }

    const scheduledTime = scheduled_start_time || start_time;
    const isLive = is_live_scheduled !== false ? 1 : 0;

    const result = db.prepare(`
      INSERT INTO live_sessions (course_id, title, start_time, end_time, scheduled_start_time, is_live_scheduled)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(courseId, title.trim(), start_time, end_time, scheduledTime, isLive);

    return res.status(201).json({
      success: true,
      message: `Live class scheduled for "${course.title}" successfully.`,
      session: {
        id: result.lastInsertRowid,
        course_id: courseId,
        title: title.trim(),
        start_time,
        end_time,
        scheduled_start_time: scheduledTime,
        is_live_scheduled: !!isLive
      }
    });
  } catch (err: any) {
    console.error("[CREATE LIVE SESSION ERR]", err);
    return res.status(500).json({ error: "Failed to schedule live class: " + err.message });
  }
}

export function listLiveSessions(req: Request, res: Response) {
  const { courseId } = req.params;

  try {
    const sessions = db.prepare(`
      SELECT id, course_id, title, start_time, end_time, scheduled_start_time, is_live_scheduled FROM live_sessions
      WHERE course_id = ?
      ORDER BY datetime(start_time) ASC
    `).all(courseId) as any[];

    return res.json({
      success: true,
      sessions: sessions.map(s => ({
        ...s,
        is_live_scheduled: !!s.is_live_scheduled
      }))
    });
  } catch (err: any) {
    console.error("[GET LIVE SESSIONS ERR]", err);
    return res.status(500).json({ error: "Failed to retrieve live sessions: " + err.message });
  }
}

export function joinLiveSession(req: Request, res: Response) {
  const user = (req as any).user;
  const { sessionId } = req.params;
  const normalizedEmail = user.email.trim().toLowerCase();

  try {
    const session = db.prepare("SELECT * FROM live_sessions WHERE id = ?").get(sessionId) as any;
    if (!session) {
      return res.status(404).json({ error: "Scheduled live session not found." });
    }

    if (user.role !== "admin") {
      const isEnrolled = db.prepare(`
        SELECT 1 FROM enrollments WHERE email = ? AND courseId = ? AND (payment_status IS NULL OR payment_status != 'pending')
      `).get(normalizedEmail, session.course_id);

      if (!isEnrolled) {
        return res.status(403).json({ error: "Access Denied: You must be registered in this course to join the live session." });
      }
    }

    const startEpoch = new Date(session.start_time).getTime();
    const endEpoch = new Date(session.end_time).getTime();
    const currentEpoch = Date.now();
    const joinWindowStart = startEpoch - (5 * 60 * 1000); // 5 minutes cushion

    if (currentEpoch < joinWindowStart) {
      const minsDiff = Math.ceil((joinWindowStart - currentEpoch) / 60000);
      return res.status(403).json({
        error: `Meeting is locked. The classroom opens exactly 5 minutes before start: ready in ${minsDiff} minutes.`,
        readyInMs: joinWindowStart - currentEpoch
      });
    }

    if (currentEpoch > endEpoch) {
      return res.status(403).json({ error: "Forbidden: This scheduled live classroom session has already ended." });
    }

    const generatedJitsiUrl = `https://meet.jit.si/MountechAcademy-LiveClass-${session.id || session.course_id}`;

    if (req.headers.accept?.includes("text/html") || req.query.redirect === "true") {
      return res.redirect(generatedJitsiUrl);
    }

    return res.json({
      success: true,
      meetUrl: generatedJitsiUrl
    });
  } catch (err: any) {
    console.error("[JOIN LIVE SESSION GATEKEEPER ERR]", err);
    return res.status(500).json({ error: "Gatekeeper check failed: " + err.message });
  }
}

export function getJaasToken(req: Request, res: Response) {
  const user = (req as any).user;
  if (!user) {
    return res.status(401).json({ error: "Unauthorized. Authentication is required." });
  }

  const { lessonId } = req.params;
  
  const appId = process.env.JAAS_APP_ID;
  const apiKeyId = process.env.JAAS_API_KEY_ID;
  const privateKey = process.env.JAAS_PRIVATE_KEY;

  if (!appId || appId.includes("vpaas-magic-cookie") || appId === "") {
    return res.status(500).json({ 
      error: "JAAS_APP_ID environment variable is missing or using a placeholder value. Please configure your JaaS App ID in the Settings -> Environment Variables menu." 
    });
  }

  if (!apiKeyId || apiKeyId.includes("your-jaas") || apiKeyId === "") {
    return res.status(500).json({ 
      error: "JAAS_API_KEY_ID environment variable is missing or using a placeholder value. Please configure your JaaS API Key ID in the Settings -> Environment Variables menu." 
    });
  }

  if (!privateKey || privateKey.includes("MIIE...") || privateKey === "") {
    return res.status(500).json({ 
      error: "JAAS_PRIVATE_KEY environment variable is missing or using a placeholder value. Please configure your PEM-formatted RSA Private Key (beginning with -----BEGIN RSA PRIVATE KEY-----) in the Settings -> Environment Variables menu." 
    });
  }

  try {
    const isModerator = user.role === "instructor" || user.role === "admin";
    
    const payload = {
      aud: "jitsi",
      iss: "chat",
      sub: appId,
      room: "*",
      context: {
        user: {
          id: String(user.id),
          name: user.name,
          email: user.email,
        },
        features: {
          moderator: isModerator ? true : false,
        }
      }
    };

    const formattedPrivateKey = privateKey.replace(/\\n/g, '\n').trim();

    // Verify key format before signing to prevent confusing crypto crashes
    if (!formattedPrivateKey.startsWith("-----BEGIN")) {
      return res.status(400).json({
        error: "JAAS_PRIVATE_KEY does not appear to be a valid PEM private key. It must start with '-----BEGIN PRIVATE KEY-----' or '-----BEGIN RSA PRIVATE KEY-----'. Please check your configuration in the Environment Variables."
      });
    }

    const token = jwt.sign(payload, formattedPrivateKey, {
      algorithm: "RS256",
      expiresIn: "2h",
      keyid: apiKeyId,
      header: {
        alg: "RS256",
        kid: apiKeyId,
      } as any
    });

    return res.json({
      success: true,
      token,
    });
  } catch (err: any) {
    console.error("[JAAS TOKEN EXCEPTION]", err);
    let userFriendlyError = err.message;
    if (err.message.includes("asymmetric key")) {
      userFriendlyError = "The JAAS_PRIVATE_KEY provided is not a valid asymmetric RSA key. Ensure you copied the entire PEM-formatted block, including the BEGIN and END lines, and configured it correctly as an RSA Private Key.";
    }
    return res.status(500).json({ error: "Failed to generate security token: " + userFriendlyError });
  }
}
