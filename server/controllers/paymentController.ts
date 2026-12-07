import { Request, Response } from "express";
import db from "../db/database.js";
import { sendPaymentApprovedEmail, sendPaymentPendingEmail } from "../utils/notifications.js";

function generateReferenceCode(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let result = "";
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

// Student: register for a paid course. No payment details are handed out; the
// team contacts the student, and an admin approves once payment is confirmed.
export async function createManualCheckout(req: Request, res: Response) {
  const user = (req as any).user;
  const { courseId } = req.body;

  if (!courseId) {
    return res.status(400).json({ error: "Missing courseId." });
  }

  const email = user.email.trim().toLowerCase();

  try {
    const course = db.prepare("SELECT title, price, price_label, isPaid, is_locked FROM courses WHERE id = ?").get(courseId) as
      | { title: string; price: number; price_label: string; isPaid: number; is_locked: number }
      | undefined;
    if (!course) return res.status(404).json({ error: "Course not found." });

    const existing = db.prepare("SELECT payment_status, payment_reference FROM enrollments WHERE email = ? AND courseId = ?")
      .get(email, courseId) as { payment_status: string; payment_reference: string } | undefined;
    if (existing) {
      if (existing.payment_status !== "pending") {
        return res.status(400).json({ error: "You are already enrolled in this course." });
      }
      // Already registered: no second email.
      return res.json({ success: true, payment_reference: existing.payment_reference, amount: course.price });
    }

    if (course.is_locked) return res.status(403).json({ error: "This course is not open for enrollment." });
    if (!course.isPaid) return res.status(400).json({ error: "This course is free. Enroll directly." });

    const reference = generateReferenceCode();
    db.prepare(`
      INSERT INTO enrollments (email, name, courseId, courseTitle, status, timestamp, payment_method, payment_status, payment_reference)
      VALUES (?, ?, ?, ?, 'Enrolled', ?, 'manual_bank', 'pending', ?)
    `).run(email, user.name, courseId, course.title, new Date().toISOString(), reference);

    await sendPaymentPendingEmail(
      { email, name: user.name, role: user.role },
      [{ title: course.title, price: course.price, priceLabel: course.price_label, reference }]
    );

    return res.json({ success: true, payment_reference: reference, amount: course.price });
  } catch (error: any) {
    console.error("[MANUAL CHECKOUT ERROR]", error);
    return res.status(500).json({ error: "Failed to register for this course." });
  }
}

// Admin: Get all pending payments with user and course join-data
export async function getPendingPayments(req: Request, res: Response) {
  try {
    const pending = db.prepare(`
      SELECT 
        e.id, 
        e.email, 
        e.name, 
        e.courseId, 
        e.courseTitle, 
        e.timestamp, 
        e.payment_method, 
        e.payment_status, 
        e.payment_reference,
        c.price,
        c.price_label AS priceLabel
      FROM enrollments e
      LEFT JOIN courses c ON e.courseId = c.id
      WHERE e.payment_status = 'pending'
      ORDER BY e.timestamp DESC
    `).all() as any[];

    return res.json({ success: true, payments: pending });
  } catch (error: any) {
    console.error("[PENDING PAYMENTS ERROR]", error);
    return res.status(500).json({ error: "Failed to load pending manual bank transfers: " + error.message });
  }
}

// Admin: Approve a manual payment to unlock student access
export async function approvePayment(req: Request, res: Response) {
  const { enrollmentId } = req.params;

  try {
    const enrollment = db.prepare(`
      SELECT * FROM enrollments WHERE id = ?
    `).get(enrollmentId) as any;

    if (!enrollment) {
      return res.status(404).json({ error: "Enrollment record not found." });
    }

    if (enrollment.payment_status === 'completed') {
      return res.status(400).json({ error: "This enrollment payment has already been approved." });
    }

    // Update payment_status to 'completed'
    db.prepare(`
      UPDATE enrollments
      SET payment_status = 'completed'
      WHERE id = ?
    `).run(enrollmentId);

    const course = db.prepare("SELECT title FROM courses WHERE id = ?").get(enrollment.courseId) as { title: string } | undefined;
    const emailSent = await sendPaymentApprovedEmail(
      { email: enrollment.email, name: enrollment.name, role: "student" },
      [course?.title ?? enrollment.courseTitle]
    );

    return res.json({
      success: true,
      emailSent,
      message: `Course unlocked for ${enrollment.email}. ${emailSent ? "They have been emailed." : "The email could not be sent, so please tell them yourself."}`
    });
  } catch (error: any) {
    console.error("[APPROVE PAYMENT ERROR]", error);
    return res.status(500).json({ error: "Failed to approve payment: " + error.message });
  }
}
