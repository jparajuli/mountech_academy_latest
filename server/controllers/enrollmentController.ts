import { Request, Response } from "express";
import crypto from "crypto";
import db from "../db/database.js";
import { verifyToken } from "../middlewares/auth.js";
import { canManageCourse, teachingCourseIds } from "../utils/access.js";
import { sendEmail } from "../utils/mailer.js";
import { escapeHtml } from "../utils/html.js";
import { generateCertificatePDF } from "../services/CertificateService.js";
import { issueIfEarned } from "../utils/completion.js";
import { getBaseUrl } from "../utils/baseUrl.js";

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

// The certificate PDF. It exists only once the completion rules are met.
export async function certificateDownload(req: Request, res: Response) {
  // The token may come as a query parameter, for a plain download link
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith("Bearer ") ? authHeader.split(" ")[1] : String(req.query.token || "");

  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ error: "Sign in to download your certificate." });
  }
  const email = payload.email.trim().toLowerCase();
  const account = db.prepare("SELECT is_active FROM users WHERE email = ?").get(email) as { is_active: number } | undefined;
  if (account?.is_active === 0) {
    return res.status(403).json({ error: "This account is deactivated. Contact your administrator." });
  }

  const courseId = (req.params.courseId || req.query.courseId) as string;
  if (!courseId) {
    return res.status(400).json({ error: "Missing courseId." });
  }

  try {
    const certificate = issueIfEarned(email, courseId);
    if (!certificate) {
      return res.status(403).json({ error: "Certificate locked. Finish the course requirements to earn it." });
    }
    if (certificate.revoked_at) {
      return res.status(403).json({ error: "This certificate has been withdrawn. Contact the academy." });
    }

    const enrollment = db.prepare("SELECT certificate_downloaded_at FROM enrollments WHERE LOWER(email) = ? AND courseId = ?")
      .get(email, courseId) as { certificate_downloaded_at: string | null } | undefined;
    if (enrollment?.certificate_downloaded_at && req.query.confirm !== "true") {
      return res.status(409).json({
        alreadyDownloaded: true,
        downloadedAt: enrollment.certificate_downloaded_at,
        message: "Certificate already downloaded."
      });
    }

    const pdf = await generateCertificatePDF({
      learnerName: certificate.learner_name,
      courseTitle: certificate.course_title,
      instructorName: certificate.instructor_name,
      issuedAt: certificate.issued_at,
      code: certificate.code,
      verifyUrl: `${getBaseUrl().replace(/\/$/, "")}/certificates/${certificate.code}`,
    });

    db.prepare("UPDATE enrollments SET certificate_downloaded_at = datetime('now') WHERE LOWER(email) = ? AND courseId = ? AND certificate_downloaded_at IS NULL")
      .run(email, courseId);

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="MounTech certificate ${certificate.code}.pdf"`);
    return res.send(pdf);
  } catch (err: any) {
    console.error("Certificate PDF generation error:", err.message);
    return res.status(500).json({ error: "The certificate PDF could not be made. Contact the academy." });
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
