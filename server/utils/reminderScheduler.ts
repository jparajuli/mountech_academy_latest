import crypto from "crypto";
import db from "../db/database.js";
import { sendLiveClassReminderEmail } from "./email.js";
import { classroomUrl } from "./meetings.js";

// A class is announced once, when it is at most this far away: one hour. A job that runs
// every 5 to 15 minutes sends it between 45 and 60 minutes before the start and never misses one.
export const REMINDER_WINDOW_MS = 60 * 60 * 1000;

/** Emails the learners of every class starting soon. Each class is claimed first, so it is sent only once. */
export async function processReminderEmails(now = Date.now()): Promise<{ classes: number; emails: number }> {
  let classes = 0;
  let emails = 0;
  try {
    const sessions = db.prepare(`
      SELECT id, course_id, title, start_time, end_time, cohort_id
      FROM live_sessions
      WHERE reminder_sent = 0
    `).all() as any[];

    for (const session of sessions) {
      const diffMs = new Date(session.start_time).getTime() - now;
      if (!(diffMs > 0 && diffMs <= REMINDER_WINDOW_MS)) continue;

      // Only the run that changes the flag sends the emails
      if (db.prepare("UPDATE live_sessions SET reminder_sent = 1 WHERE id = ? AND reminder_sent = 0").run(session.id).changes === 0) continue;
      classes++;

      const course = db.prepare("SELECT title FROM courses WHERE id = ?").get(session.course_id) as { title: string } | undefined;
      const learners = db.prepare(`
        SELECT email, name FROM enrollments
        WHERE courseId = ? AND (payment_status IS NULL OR payment_status != 'pending')
          AND (? IS NULL OR cohort_id = ?)
      `).all(session.course_id, session.cohort_id, session.cohort_id) as any[];

      for (const learner of learners) {
        try {
          await sendLiveClassReminderEmail(
            learner.email.trim(),
            learner.name.trim(),
            session.title.trim(),
            session.start_time,
            classroomUrl(session.course_id),
            course?.title ?? "your course"
          );
          emails++;
        } catch (err) {
          console.error(`[REMINDER] Could not email ${learner.email}:`, err);
        }
      }
    }
  } catch (err: any) {
    console.error("[REMINDER] Failed:", err);
  }
  return { classes, emails };
}

/** Whether a request carries the cron secret. Vercel Cron sends it as a bearer token. */
export function cronAllowed(header: string | undefined): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header?.startsWith("Bearer ")) return false;
  const given = Buffer.from(header.slice(7));
  const wanted = Buffer.from(secret);
  return given.length === wanted.length && crypto.timingSafeEqual(given, wanted);
}

// Only for running the server on a computer; Vercel runs no timers, so it calls /api/cron/reminders
export function startLiveSessionReminderScheduler() {
  processReminderEmails();
  const timer = setInterval(() => { processReminderEmails(); }, 60 * 1000);
  return () => clearInterval(timer);
}
