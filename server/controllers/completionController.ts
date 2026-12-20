// The learner's classroom, submissions and grading, the gradebook and certificates.
import { Request, Response } from "express";
import { materialsForLearner } from "./materialController.js";
import { previousQuizPassed } from "../utils/progression.js";
import db from "../db/database.js";
import { userName } from "../utils/drafts.js";
import { certificateUrl } from "../utils/certificateCode.js";
import {
  APPROVED,
  accessExpired,
  ATTENDANCE_REQUIRED,
  attendanceOf,
  cohortById,
  completedModules,
  completionStatus,
  issueIfEarned,
  latestSubmission,
  moduleList,
} from "../utils/completion.js";

const courseRow = (id: string) => db.prepare("SELECT id, title, delivery, syllabus FROM courses WHERE id = ?").get(id) as any;

const submissionView = (s: any) => ({
  id: s.id,
  kind: s.kind,
  url: s.url,
  note: s.note,
  submittedAt: s.submitted_at,
  status: s.status,
  grade: s.grade,
  feedback: s.feedback,
  gradedBy: s.graded_by ? userName(s.graded_by) : null,
});

const certificateView = (c: any) =>
  c ? { code: c.code, issuedAt: c.issued_at, url: certificateUrl(c.code), withdrawn: !!c.revoked_at } : null;

export function getClassroom(req: Request, res: Response) {
  const course = courseRow(req.params.courseId);
  if (!course) return res.status(404).json({ error: "Course not found." });
  const email = req.user!.email.toLowerCase();

  // Issue first, so the page shows a certificate earned since the last visit
  const certificate = issueIfEarned(email, course.id);
  const status = completionStatus(email, course.id);
  const expired = accessExpired(email, course.id);

  const cohortId = status?.cohort?.id ?? null;
  // Learners see their cohort's classes and course-wide ones; staff see all
  const classes = (db.prepare("SELECT id, title, start_time, end_time, cohort_id, meeting_provider, recording_url FROM live_sessions WHERE course_id = ? ORDER BY datetime(start_time)").all(course.id) as any[])
    .filter((s) => !status || !s.cohort_id || s.cohort_id === cohortId)
    .map((s) => {
      const mark = db.prepare("SELECT present FROM attendance WHERE session_id = ? AND email = ?").get(s.id, email) as any;
      return {
        id: s.id,
        title: s.title,
        start: s.start_time,
        end: s.end_time,
        recordingUrl: s.recording_url || "",
        counts: !!cohortId && s.cohort_id === cohortId,
        present: mark ? mark.present === 1 : null,
      };
    });
  const mine = attendanceOf(email, cohortId);
  const attendance = status && cohortId
    ? { ...mine, required: ATTENDANCE_REQUIRED, needed: Math.ceil((ATTENDANCE_REQUIRED * mine.classes) / 100) }
    : null;

  const lessons = db.prepare("SELECT id, order_index, document_key, video_playback_id FROM lessons WHERE course_id = ?").all(course.id) as any[];
  const done = completedModules(email, course.id);
  const modules = moduleList(course.syllabus).map((m, i) => {
    const lesson = lessons.find((l) => l.order_index === i + 1);
    const open = !!lesson && !expired;
    const quizzes = open
      ? (db.prepare("SELECT id, title FROM exams WHERE course_id = ? AND lesson_id = ? AND is_published = 1").all(course.id, lesson.id) as any[])
          .map((q) => ({
            id: q.id,
            title: q.title,
            passed: !!db.prepare("SELECT 1 FROM exam_attempts WHERE exam_id = ? AND LOWER(user_id) = ? AND passed = 1").get(q.id, email),
          }))
      : [];
    // A learner meets the next module's notebook and slides only after passing the quiz of the one before
    const locked = !!status && open && !previousQuizPassed(course.id, i + 1, email);
    const before = moduleList(course.syllabus)[i - 1];
    return {
      locked,
      lockedReason: locked ? `Pass the quiz for “${String(before?.title || `Module ${i}`)}” to open this module's notebook and slides.` : "",
      chapter: String(m?.chapter || `Module ${i + 1}`),
      title: String(m?.title || `Module ${i + 1}`),
      description: String(m?.description || ""),
      done: done.includes(i),
      notes: open
        ? ((db.prepare("SELECT body FROM lesson_notes WHERE lesson_id = ? AND published = 1").get(lesson.id) as any)?.body ?? "")
        : "",
      materials: open && !locked ? materialsForLearner(lesson.id, email) : [],
      quizzes,
    };
  });

  const submissions = (db.prepare("SELECT * FROM submissions WHERE course_id = ? AND email = ? ORDER BY id DESC").all(course.id, email) as any[])
    .map(submissionView);

  res.json({
    success: true,
    course: { id: course.id, title: course.title, delivery: course.delivery },
    learner: !!status,
    expired,
    cohort: status?.cohort
      ? { name: status.cohort.name, startDate: status.cohort.start_date, endDate: status.cohort.end_date, instructorName: status.cohort.instructor_name || "" }
      : null,
    classes,
    attendance,
    modules,
    checks: status?.checks ?? [],
    submissions,
    certificate: certificateView(certificate),
  });
}

export function submitWork(req: Request, res: Response) {
  const course = courseRow(req.params.courseId);
  if (!course) return res.status(404).json({ error: "Course not found." });
  const email = req.user!.email.toLowerCase();
  if (!completionStatus(email, course.id)) {
    return res.status(403).json({ error: "Only learners registered on this course can submit work." });
  }
  const { kind, url, note } = req.body;
  if (latestSubmission(email, course.id, kind)?.status === "passed") {
    return res.status(409).json({ error: `Your ${kind} has already passed.` });
  }
  // A new row each time: earlier submissions and their feedback are kept
  const result = db.prepare("INSERT INTO submissions (course_id, email, kind, url, note, submitted_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(course.id, email, kind, url, note, new Date().toISOString());
  issueIfEarned(email, course.id);
  res.status(201).json({ success: true, id: Number(result.lastInsertRowid) });
}

export function gradeSubmission(req: Request, res: Response) {
  const { courseId, submissionId } = req.params;
  const submission = db.prepare("SELECT * FROM submissions WHERE id = ? AND course_id = ?").get(submissionId, courseId) as any;
  if (!submission) return res.status(404).json({ error: "Submission not found." });
  if (submission.email === req.user!.email.toLowerCase()) {
    return res.status(403).json({ error: "You cannot grade your own work." });
  }
  if (latestSubmission(submission.email, courseId, submission.kind).id !== submission.id) {
    return res.status(409).json({ error: "The learner has sent a newer version. Grade that one." });
  }
  const { status, grade, feedback } = req.body;
  db.prepare("UPDATE submissions SET status = ?, grade = ?, feedback = ?, graded_by = ?, graded_at = ? WHERE id = ?")
    .run(status, grade ?? null, feedback, req.user!.email, new Date().toISOString(), submission.id);
  issueIfEarned(submission.email, courseId);
  res.json({ success: true });
}

function gradebookRows(courseId: string) {
  const course = courseRow(courseId);
  const total = moduleList(course.syllabus).length;
  const learners = db.prepare(`
    SELECT LOWER(email) AS email, MIN(name) AS name, MAX(cohort_id) AS cohortId
    FROM enrollments WHERE courseId = ? AND ${APPROVED}
    GROUP BY LOWER(email) ORDER BY name
  `).all(courseId) as any[];

  return learners.map((l) => {
    const certificate = issueIfEarned(l.email, courseId);
    const attendance = attendanceOf(l.email, l.cohortId);
    const quiz = db.prepare(`
      SELECT MAX(ea.score) AS score FROM exam_attempts ea JOIN exams ex ON ex.id = ea.exam_id
      WHERE ex.course_id = ? AND LOWER(ea.user_id) = ? AND ea.completed_at IS NOT NULL
    `).get(courseId, l.email) as any;
    const work = (kind: "capstone" | "project") => {
      const s = latestSubmission(l.email, courseId, kind);
      return s ? submissionView(s) : null;
    };
    return {
      name: l.name as string,
      email: l.email as string,
      cohort: cohortById(l.cohortId)?.name || "",
      attendance,
      modulesDone: completedModules(l.email, courseId).filter((i) => i < total).length,
      modulesTotal: total,
      bestQuiz: (quiz?.score ?? null) as number | null,
      capstone: work("capstone"),
      project: work("project"),
      certificate: certificateView(certificate),
    };
  });
}

export function getGradebook(req: Request, res: Response) {
  if (!courseRow(req.params.courseId)) return res.status(404).json({ error: "Course not found." });
  res.json({ success: true, rows: gradebookRows(req.params.courseId) });
}

// Cells that a spreadsheet would run as a formula are written as text
export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function exportGradebook(req: Request, res: Response) {
  const course = courseRow(req.params.courseId);
  if (!course) return res.status(404).json({ error: "Course not found." });

  const header = [
    "Name", "Email", "Cohort", "Classes attended", "Classes held", "Attendance %", "Modules done", "Modules",
    "Best quiz %", "Capstone", "Capstone grade", "Project", "Project grade", "Certificate code", "Issued", "Withdrawn",
  ];
  const rows = gradebookRows(course.id).map((r) => [
    r.name, r.email, r.cohort, r.attendance.present, r.attendance.classes, r.attendance.classes ? r.attendance.percent : "",
    r.modulesDone, r.modulesTotal, r.bestQuiz, r.capstone?.status, r.capstone?.grade, r.project?.status, r.project?.grade,
    r.certificate?.code, r.certificate?.issuedAt.slice(0, 10), r.certificate?.withdrawn ? "yes" : "",
  ]);

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="gradebook-${course.id.replace(/[^\w-]/g, "")}.csv"`);
  res.setHeader("Cache-Control", "no-store");
  // The byte order mark makes Excel read names in any script correctly
  res.send("﻿" + [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n");
}

// Public: lets an employer check a certificate. Nothing beyond these fields.
export function verifyCertificate(req: Request, res: Response) {
  const code = String(req.params.code).trim().toUpperCase();
  const c = db.prepare("SELECT learner_name, course_title, instructor_name, issued_at, revoked_at FROM certificates WHERE code = ?").get(code) as any;
  res.setHeader("Cache-Control", "no-store");
  if (!c) return res.status(404).json({ error: "No certificate has this code." });
  res.json({
    success: true,
    valid: !c.revoked_at,
    learnerName: c.learner_name,
    courseTitle: c.course_title,
    instructorName: c.instructor_name,
    issuedAt: c.issued_at,
  });
}

export function setWithdrawn(withdrawn: boolean) {
  return (req: Request, res: Response) => {
    const result = db.prepare("UPDATE certificates SET revoked_at = ? WHERE code = ?")
      .run(withdrawn ? new Date().toISOString() : null, String(req.params.code).toUpperCase());
    if (!result.changes) return res.status(404).json({ error: "No certificate has this code." });
    res.json({ success: true, withdrawn });
  };
}
