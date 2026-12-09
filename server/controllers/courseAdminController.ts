// The administrator's view of all courses, and spreadsheets of courses, people and enrolments.
// Read only; none of these change anything.
import { Request, Response } from "express";
import db from "../db/database.js";
import { catchAsync } from "../utils/catchAsync.js";
import { sendCsv } from "../utils/csv.js";
import { describe as describeUser } from "./userAdminController.js";

const PAID = "(e.payment_status IS NULL OR e.payment_status != 'pending')";

function overview() {
  const nextClass = db.prepare("SELECT course_id, MIN(start_time) AS start FROM live_sessions WHERE end_time > ? GROUP BY course_id");
  const next = new Map((nextClass.all(new Date().toISOString()) as any[]).map((r) => [r.course_id, r.start as string]));
  const names = new Map<string, string[]>();
  for (const r of db.prepare(`
    SELECT ci.course_id AS id, p.full_name AS name FROM course_instructors ci
    JOIN instructor_profiles p ON p.id = ci.instructor_profile_id ORDER BY ci.rowid
  `).all() as any[]) names.set(r.id, [...(names.get(r.id) || []), r.name]);

  return (db.prepare(`
    SELECT c.id, c.title, c.type, c.difficulty, c.topic, c.is_locked AS locked, c.isPaid, c.price, c.price_label AS priceLabel, c.syllabus,
      (SELECT COUNT(*) FROM enrollments e WHERE e.courseId = c.id AND ${PAID}) AS learners,
      (SELECT COUNT(*) FROM enrollments e WHERE e.courseId = c.id AND e.payment_status = 'pending') AS pending,
      (SELECT COUNT(*) FROM cohorts k WHERE k.course_id = c.id) AS cohorts,
      (SELECT COUNT(*) FROM exams x WHERE x.course_id = c.id) AS exams,
      (SELECT COUNT(*) FROM course_drafts d WHERE d.course_id = c.id) AS drafts
    FROM courses c ORDER BY LOWER(c.title)
  `).all() as any[]).map((c) => {
    let lessons = 0;
    try { const list = JSON.parse(c.syllabus || "[]"); lessons = Array.isArray(list) ? list.length : 0; } catch { /* no lessons listed */ }
    return {
      id: c.id, title: c.title, type: c.type, difficulty: c.difficulty, topic: c.topic,
      locked: c.locked === 1, isPaid: c.isPaid === 1, price: c.price, priceLabel: c.priceLabel,
      lessons, learners: c.learners, pending: c.pending, cohorts: c.cohorts, exams: c.exams, hasDraft: c.drafts > 0,
      instructors: names.get(c.id) || [], nextClass: next.get(c.id) || null,
    };
  });
}

export const getCourseOverview = catchAsync(async (_req: Request, res: Response) => {
  res.json({ success: true, courses: overview() });
});

export const exportCourses = catchAsync(async (_req: Request, res: Response) => {
  sendCsv(res, "courses.csv",
    ["Course", "Type", "Level", "Visible to learners", "Fee", "Lessons", "Exams", "Learners", "Pending payments", "Instructors", "Next class"],
    overview().map((c) => [c.title, c.type, c.difficulty, c.locked ? "No (locked)" : "Yes", c.isPaid ? (c.priceLabel || c.price || "Fee on request") : "Free",
      c.lessons, c.exams, c.learners, c.pending, c.instructors.join("; "), c.nextClass || ""]));
});

export const exportUsers = catchAsync(async (_req: Request, res: Response) => {
  const titles = new Map((db.prepare("SELECT id, title FROM courses").all() as any[]).map((c) => [c.id, c.title as string]));
  const rows = (db.prepare("SELECT * FROM users ORDER BY LOWER(name)").all() as any[]).map(describeUser);
  sendCsv(res, "users.csv", ["Name", "Email", "Role", "Status", "Courses"],
    rows.map((u) => [u.name, u.email, u.role, u.status, u.courseIds.map((id: string) => titles.get(id) || id).join("; ")]));
});

// No payment reference is exported, only the method and the status
export const exportEnrolments = catchAsync(async (_req: Request, res: Response) => {
  const rows = db.prepare(`
    SELECT e.name, e.email, c.title AS course, e.status, e.payment_method AS method, e.payment_status AS paid, e.timestamp, e.course_completed_at AS completed
    FROM enrollments e LEFT JOIN courses c ON c.id = e.courseId ORDER BY e.timestamp DESC
  `).all() as any[];
  sendCsv(res, "enrolments.csv", ["Name", "Email", "Course", "Status", "Payment method", "Payment status", "Enrolled", "Completed"],
    rows.map((r) => [r.name, r.email, r.course, r.status, r.method, r.paid || "", r.timestamp, r.completed]));
});
