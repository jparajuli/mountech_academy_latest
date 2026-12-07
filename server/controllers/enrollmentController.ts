import { Request, Response } from "express";
import crypto from "crypto";
import db from "../db/database.js";
import { verifyToken } from "../middlewares/auth.js";
import { canManageCourse, isEnrolled, teachingCourseIds } from "../utils/access.js";
import { sendEmail } from "../utils/mailer.js";
import { escapeHtml } from "../utils/html.js";
import { generateCertificatePDF } from "../services/CertificateService.js";

function getCourseTitle(courseId: string): string {
  try {
    const course = db.prepare("SELECT title FROM courses WHERE id = ?").get(courseId) as { title: string } | undefined;
    if (course && course.title) {
      return course.title;
    }
  } catch (err: any) {
    console.error("Failed to query course title from DB:", err.message);
  }

  const titles: Record<string, string> = {
    "chatgpt-prompt-engineering": "ChatGPT Prompt Engineering for Developers",
    "ai-agentic-design-patterns": "AI Agentic Design Patterns with AutoGen",
    "deep-learning-specialization": "Deep Learning Specialization",
    "ai-python-for-beginners": "AI Python for Beginners",
    "building-systems-chatgpt-api": "Building Systems with the ChatGPT API",
    "practical-rag-vector-databases": "Practical RAG with Vector Databases",
    "generative-ai-with-llms": "Generative AI with Large Language Models",
  };
  return titles[courseId] || "Professional Academy Course";
}

// Get Enrolled Courses list for authenticated user
export async function getEnrollments(req: Request, res: Response) {
  const user = (req as any).user;
  const normalizedEmail = user.email.trim().toLowerCase();

  try {
    const localEnrollments = db.prepare("SELECT * FROM enrollments WHERE email = ? AND (payment_status IS NULL OR payment_status != 'pending')").all(normalizedEmail) as any[];
    const userLocalIDs = localEnrollments.map((e) => e.courseId);
    const userCompletedLocalIDs = localEnrollments.filter((e) => e.status === "Completed").map((e) => e.courseId);

    return res.json({
      enrollments: Array.from(new Set(userLocalIDs)),
      completions: Array.from(new Set(userCompletedLocalIDs)),
      rawEnrollments: localEnrollments,
      teaching: teachingCourseIds(user),
      sheetsSynced: false
    });
  } catch (error: any) {
    return res.status(500).json({ error: "Failed to fetch registrations: " + error.message });
  }
}

// Enroll in a Course request
export async function enroll(req: Request, res: Response) {
  const user = (req as any).user;
  const { courseId } = req.body;
  const normalizedEmail = user.email.trim().toLowerCase();

  try {
    // 1. Record enrollment in SQLite database
    const alreadyEnrolled = db.prepare(`
      SELECT 1 FROM enrollments WHERE email = ? AND courseId = ?
    `).get(normalizedEmail, courseId);

    if (!alreadyEnrolled) {
      const course = db.prepare("SELECT title, isPaid, is_locked FROM courses WHERE id = ?").get(courseId) as
        | { title: string; isPaid: number; is_locked: number }
        | undefined;
      if (!course) {
        return res.status(404).json({ error: "Course not found." });
      }
      if (!canManageCourse(user, courseId)) {
        if (course.is_locked) {
          return res.status(403).json({ error: "This course is not open for enrollment." });
        }
        if (course.isPaid) {
          return res.status(403).json({ error: "This is a paid course. Register for it and an administrator will unlock it once payment is confirmed." });
        }
      }

      const courseTitle = course.title;
      const insertStmt = db.prepare(`
        INSERT INTO enrollments (email, name, courseId, courseTitle, status, timestamp)
        VALUES (?, ?, ?, ?, 'Enrolled', ?)
      `);
      insertStmt.run(normalizedEmail, user.name, courseId, courseTitle, new Date().toISOString());

      // Dispatch automated confirmation email securely using nodemailer helper
      await sendEmail(
        normalizedEmail,
        `Enrollment Confirmed: ${courseTitle} 🎓`,
        `
          <div style="font-family: 'Inter', system-ui, sans-serif; padding: 30px; line-height: 1.6; color: #111827; max-width: 600px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 12px; background: #ffffff;">
            <div style="text-align: center; margin-bottom: 20px;">
              <h1 style="color: #0070f3; font-size: 24px; font-weight: 800; margin: 0; font-family: monospace;">MOUNTECH ACADEMY</h1>
              <p style="color: #6b7280; font-size: 11px; text-transform: uppercase; tracking-wider: 1px; margin: 5px 0 0 0;">Interactive Technology Certifications</p>
            </div>
            <hr style="border: 0; border-top: 1px solid #f3f4f6; margin-bottom: 20px;" />
            <h2 style="font-size: 18px; font-weight: 700; color: #111827; margin-top: 0;">Enrollment Registration Success!</h2>
            <p>Dear <strong>${escapeHtml(user.name)}</strong>,</p>
            <p>Congratulations! Your academic registration has been received successfully. You have unlocked live access to the following classroom:</p>
            
            <div style="background: #f0f7ff; border-left: 4px solid #0070f3; border-radius: 4px; padding: 15px; margin: 20px 0;">
              <strong style="font-size: 15px; color: #0050b3;">${escapeHtml(courseTitle)}</strong><br/>
              <span style="font-size: 11px; color: #6b7280; font-family: monospace; font-weight: 600;">Track Code: ${escapeHtml(courseId)}</span>
            </div>

            <p style="font-size: 13px; color: #4b5563;">
              To start attending sessions, access study materials uploaded by your course instructors, and complete assignments, visit the course page of your Scholar Catalog dashboard.
            </p>
            
            <hr style="border: 0; border-top: 1px solid #f3f4f6; margin: 25px 0;" />
            <p style="font-size: 11px; color: #9ca3af; line-height: 1.4; margin: 0;">
              This email was sent from an automated transactional mailing server. Replies to this address are not monitored.
            </p>
          </div>
        `
      ).catch(err => {
        console.error("[SMTP_CONFIRMATION_FAIL] Failed sending confirmation message:", err.message);
      });
    }

    return res.json({
      success: true,
      sheetsSynced: false,
      message: "Enrolled in local session successfully."
    });
  } catch (error: any) {
    return res.status(500).json({ error: "Failed to enroll: " + error.message });
  }
}

// Create Course Completion Request
export async function complete(req: Request, res: Response) {
  const user = (req as any).user;
  const { courseId } = req.body;
  const normalizedEmail = user.email.trim().toLowerCase();

  try {
    // 1. Mark in SQLite database
    const existing = db.prepare("SELECT id FROM enrollments WHERE email = ? AND courseId = ?").get(normalizedEmail, courseId);

    if (!isEnrolled(user, courseId) && !canManageCourse(user, courseId)) {
      return res.status(403).json({ error: "You must be enrolled in this course to complete it." });
    }

    if (existing) {
      db.prepare("UPDATE enrollments SET status = 'Completed' WHERE email = ? AND courseId = ?").run(normalizedEmail, courseId);
    } else {
      const insertStmt = db.prepare(`
        INSERT INTO enrollments (email, name, courseId, courseTitle, status, timestamp)
        VALUES (?, ?, ?, ?, 'Completed', ?)
      `);
      insertStmt.run(normalizedEmail, user.name, courseId, getCourseTitle(courseId), new Date().toISOString());
    }

    return res.json({
      success: true,
      sheetsSynced: false,
      message: "Successfully completed course locally."
    });
  } catch (error: any) {
    return res.status(500).json({ error: "Failed to complete course: " + error.message });
  }
}

// Download dynamic completion certificate
export async function certificateDownload(req: Request, res: Response) {
  // Query token verification fallback
  const authHeader = req.headers.authorization;
  let token = "";
  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.split(" ")[1];
  } else if (req.query.token) {
    token = req.query.token as string;
  }

  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).send("<h1>Unauthorized</h1><p>Invalid or missing authentication credentials.</p>");
  }

  const account = db.prepare("SELECT is_active FROM users WHERE email = ?").get(payload.email.trim().toLowerCase()) as { is_active: number } | undefined;
  if (account?.is_active === 0) {
    return res.status(403).send("<h1>Account deactivated</h1><p>Contact your administrator.</p>");
  }

  const courseId = (req.params.courseId || req.query.courseId) as string;
  if (!courseId) {
    return res.status(400).send("<h1>Bad Request</h1><p>Missing required courseId query parameter.</p>");
  }

  // Certificate Security: Verify the student has successfully passed an exam of type 'final' for this course
  try {
    const passedFinal = db.prepare(`
      SELECT 1 
      FROM exam_attempts ea
      JOIN exams e ON ea.exam_id = e.id
      WHERE e.course_id = ? AND e.exam_type = 'final' AND ea.passed = 1 AND LOWER(ea.user_id) = ?
      LIMIT 1
    `).get(courseId, payload.email.trim().toLowerCase());

    if (!passedFinal) {
      return res.status(403).json({ error: "Certificate locked. You must pass the Final Exam to earn this certificate." });
    }
  } catch (err: any) {
    console.error("Certificate gate verification error:", err.message);
    return res.status(403).json({ error: "Certificate locked. You must pass the Final Exam to earn this certificate." });
  }

  const courseTitle = getCourseTitle(courseId);
  const dateStr = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric"
  });

  // Check the enrollments table for the certificate_downloaded_at timestamp
  try {
    const enrollment = db.prepare(`
      SELECT certificate_downloaded_at 
      FROM enrollments 
      WHERE LOWER(email) = ? AND courseId = ?
    `).get(payload.email.trim().toLowerCase(), courseId) as { certificate_downloaded_at: string | null } | undefined;

    if (enrollment && enrollment.certificate_downloaded_at && req.query.confirm !== "true") {
      return res.status(409).json({
        alreadyDownloaded: true,
        downloadedAt: enrollment.certificate_downloaded_at,
        message: "Certificate already downloaded."
      });
    }
  } catch (dbErr: any) {
    console.error("Failed to check pre-downloaded certificate timestamp:", dbErr.message);
  }

  try {
    // Interceptor: execute UPDATE to set certificate_downloaded_at = datetime('now') ONLY if previously null
    try {
      db.prepare(`
        UPDATE enrollments 
        SET certificate_downloaded_at = datetime('now')
        WHERE LOWER(email) = ? AND courseId = ? AND certificate_downloaded_at IS NULL
      `).run(payload.email.trim().toLowerCase(), courseId);
    } catch (eErr: any) {
      console.error("Backend interceptor warning: Failed to save certificate download timestamp:", eErr.message);
    }

    const certBuffer = await generateCertificatePDF(payload.name, courseTitle, dateStr);
    const safeFilename = `${courseId}_completion_certificate.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${safeFilename}"`);
    return res.send(certBuffer);
  } catch (err: any) {
    console.error("Certificate PDF generation error:", err.message);
    return res.status(500).send(`<h1>Generation Error</h1><p>${err.message}</p>`);
  }
}

// Get course average rating and list
export function getRatings(req: Request, res: Response) {
  const { courseId } = req.params;

  try {
    const courseRatings = db.prepare("SELECT * FROM ratings WHERE courseId = ? ORDER BY timestamp DESC").all(courseId) as any[];
    const count = courseRatings.length;
    const average = count > 0 
      ? Math.round((courseRatings.reduce((sum: number, r: any) => sum + r.rating, 0) / count) * 10) / 10
      : 0;

    // Public endpoint: never expose reviewers' email addresses.
    const header = req.headers.authorization;
    const viewer = header?.startsWith("Bearer ") ? verifyToken(header.slice(7))?.email.trim().toLowerCase() : undefined;

    return res.json({
      ratings: courseRatings.map(({ email, ...r }) => ({ ...r, isMine: !!viewer && email === viewer })),
      average,
      count
    });
  } catch (err: any) {
    return res.status(500).json({ error: "Failed to read rating reviews: " + err.message });
  }
}

// Submit a star rating for a course
export function submitRating(req: Request, res: Response) {
  const user = (req as any).user;
  const { courseId, rating, review } = req.body;
  const normalizedEmail = user.email.trim().toLowerCase();

  try {
    // Check if the user already submitted a rating for this course
    const existing = db.prepare("SELECT id FROM ratings WHERE courseId = ? AND email = ?").get(courseId, normalizedEmail) as any;
    const ratingId = existing ? existing.id : crypto.randomBytes(8).toString("hex");

    const newRating = {
      id: ratingId,
      courseId,
      email: normalizedEmail,
      name: user.name,
      rating,
      review: (review || "").trim(),
      timestamp: new Date().toISOString()
    };

    db.prepare(`
      INSERT OR REPLACE INTO ratings (id, courseId, email, name, rating, review, timestamp)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      newRating.id,
      newRating.courseId,
      newRating.email,
      newRating.name,
      newRating.rating,
      newRating.review,
      newRating.timestamp
    );

    return res.json({
      success: true,
      message: "Thank you! Your rating has been recorded successfully.",
      rating: newRating
    });
  } catch (err: any) {
    console.error("[SUBMIT RATING ERR]", err);
    return res.status(500).json({ error: "Failed to record star review: " + err.message });
  }
}
