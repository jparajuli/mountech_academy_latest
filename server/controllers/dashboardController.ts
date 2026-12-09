// Data for the three start pages. Each section is built from what the signed-in
// user is allowed to see.
import { Request, Response } from "express";
import db from "../db/database.js";
import { teachingCourseIds } from "../utils/access.js";
import { issueIfEarned } from "../utils/completion.js";
import { certificateUrl } from "../utils/certificateCode.js";
import { deleteDraft, describeDraft, getDraft, userName } from "../utils/drafts.js";
import { getRevision, keepOriginal, lessonChangeProblem, lessonsInUse, listRevisions, recordRevision, syncLessonText } from "../utils/syllabusRules.js";
import { missingProfileDetails } from "../utils/instructors.js";

const parseList = (json: string | null | undefined): any[] => {
  try {
    const value = JSON.parse(json || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};

const courseRow = (id: string) => db.prepare("SELECT id, title, syllabus, is_locked FROM courses WHERE id = ?").get(id) as any;

function progressOf(email: string, courseId: string) {
  const row = db.prepare("SELECT completed_json, last_opened_at FROM course_progress WHERE email = ? AND course_id = ?")
    .get(email.toLowerCase(), courseId) as any;
  return { completed: parseList(row?.completed_json) as number[], lastOpenedAt: (row?.last_opened_at as string) || null };
}

function learning(email: string) {
  const enrolments = db.prepare("SELECT * FROM enrollments WHERE LOWER(email) = ? ORDER BY timestamp DESC")
    .all(email.toLowerCase()) as any[];

  const courses: any[] = [];
  const pendingPayments: any[] = [];

  for (const e of enrolments) {
    const course = courseRow(e.courseId);
    if (!course) continue;
    if (e.payment_status === "pending") {
      pendingPayments.push({ courseId: course.id, title: course.title, reference: e.payment_reference, since: e.timestamp });
      continue;
    }
    // A certificate earned since the last visit (the cohort ended, say) appears now
    const certificate = issueIfEarned(email, course.id);
    if (certificate) e.status = "Completed";
    const progress = progressOf(email, course.id);
    const lessons = parseList(course.syllabus).map((item, i) => ({
      title: String(item?.title || `Lesson ${i + 1}`),
      done: progress.completed.includes(i),
    }));
    courses.push({
      id: course.id,
      title: course.title,
      completed: e.status === "Completed",
      certificate: certificate && !certificate.revoked_at
        ? { code: certificate.code, issuedAt: certificate.issued_at, url: certificateUrl(certificate.code) }
        : null,
      cohortId: e.cohort_id ?? null,
      lessons,
      lastOpenedAt: progress.lastOpenedAt,
    });
  }

  // Continue the most recently opened unfinished course, else the newest enrolment
  const open = courses.filter((c) => !c.completed);
  const continueCourse = [...open].sort((a, b) => (b.lastOpenedAt || "").localeCompare(a.lastOpenedAt || ""))[0];

  const now = Date.now();
  const nextSession = courses
    .flatMap((c) =>
      (db.prepare("SELECT title, start_time, end_time FROM live_sessions WHERE course_id = ? AND (cohort_id IS NULL OR cohort_id = ?)").all(c.id, c.cohortId) as any[])
        .map((s) => ({ courseId: c.id, courseTitle: c.title, title: s.title, start: s.start_time, end: s.end_time }))
    )
    .filter((s) => new Date(s.end).getTime() > now)
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())[0];

  return { courses, pendingPayments, continueCourseId: continueCourse?.id || null, nextSession: nextSession || null };
}

function teaching(courseIds: string[]) {
  return courseIds.map(courseRow).filter(Boolean).map((course) => {
    const lessonCount = parseList(course.syllabus).length;
    const enrolled = db.prepare(`
      SELECT name, email, status FROM enrollments
      WHERE courseId = ? AND (payment_status IS NULL OR payment_status != 'pending')
      ORDER BY name
    `).all(course.id) as any[];

    const students = enrolled.map((s) => {
      const best = db.prepare(`
        SELECT MAX(ea.score) AS score, MAX(ea.passed) AS passed
        FROM exam_attempts ea JOIN exams ex ON ex.id = ea.exam_id
        WHERE ex.course_id = ? AND LOWER(ea.user_id) = ? AND ea.completed_at IS NOT NULL
      `).get(course.id, s.email.toLowerCase()) as any;
      return {
        name: s.name,
        email: s.email,
        completed: s.status === "Completed",
        lessonsDone: progressOf(s.email, course.id).completed.filter((i) => i < lessonCount).length,
        bestScore: best?.score ?? null,
        passed: best?.passed === 1,
      };
    });

    const draft = getDraft(course.id);
    const upcoming = (db.prepare("SELECT title, start_time, end_time FROM live_sessions WHERE course_id = ? ORDER BY start_time").all(course.id) as any[])
      .find((s) => new Date(s.end_time).getTime() > Date.now());
    // Items staff have added that learners cannot see yet
    const hiddenMaterials = (db.prepare(`
      SELECT COUNT(*) AS n FROM materials m JOIN lessons l ON l.id = m.lesson_id
      WHERE l.course_id = ? AND m.published = 0
    `).get(course.id) as { n: number }).n;
    return {
      id: course.id,
      nextSession: upcoming ? { title: upcoming.title, start: upcoming.start_time, end: upcoming.end_time } : null,
      hiddenMaterials,
      title: course.title,
      published: !course.is_locked,
      lessonCount,
      students,
      draft: draft ? describeDraft(draft) : null,
    };
  });
}

function overview() {
  const count = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
  const drafts = (db.prepare("SELECT course_id FROM course_drafts ORDER BY updated_at DESC").all() as { course_id: string }[])
    .map(({ course_id }) => ({ courseId: course_id, title: courseRow(course_id)?.title, ...describeDraft(getDraft(course_id)!) }))
    .filter((d) => d.title);

  const changes = (db.prepare("SELECT actor, action, subject, at FROM change_log ORDER BY id DESC LIMIT 30").all() as any[])
    .map((c) => ({ ...c, subject: (c.subject && courseRow(c.subject)?.title) || c.subject }));

  return {
    users: count("SELECT COUNT(*) AS n FROM users"),
    enrolments: count("SELECT COUNT(*) AS n FROM enrollments WHERE payment_status IS NULL OR payment_status != 'pending'"),
    pendingPayments: count("SELECT COUNT(*) AS n FROM enrollments WHERE payment_status = 'pending'"),
    courses: count("SELECT COUNT(*) AS n FROM courses"),
    drafts,
    changes,
    courseList: db.prepare(`
      SELECT c.id, c.title,
             (SELECT COUNT(*) FROM enrollments e WHERE e.courseId = c.id AND (e.payment_status IS NULL OR e.payment_status != 'pending')) AS learners,
             (SELECT COUNT(*) FROM cohorts k WHERE k.course_id = c.id) AS cohorts
      FROM courses c WHERE c.is_locked = 0 ORDER BY learners DESC, c.title
    `).all(),
  };
}

export function getDashboard(req: Request, res: Response) {
  const user = req.user!;
  res.json({
    success: true,
    role: user.role,
    learning: learning(user.email),
    ...(user.role === "instructor" ? { teaching: teaching(teachingCourseIds(user)), missingProfile: missingProfileDetails(user.email) } : {}),
    ...(user.role === "admin" ? { overview: overview() } : {}),
  });
}

export function getProgress(req: Request, res: Response) {
  const { completed, lastOpenedAt } = progressOf(req.user!.email, req.params.courseId);
  res.json({ success: true, completed, saved: lastOpenedAt !== null });
}

// Records that the course was opened and, when sent, which lessons are done
export function saveProgress(req: Request, res: Response) {
  const { courseId } = req.params;
  if (!courseRow(courseId)) return res.status(404).json({ error: "Course not found." });
  const email = req.user!.email.toLowerCase();
  const completed: number[] = [...new Set<number>(req.body.completed ?? progressOf(email, courseId).completed)];
  db.prepare(`
    INSERT INTO course_progress (email, course_id, completed_json, last_opened_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(email, course_id) DO UPDATE SET completed_json = excluded.completed_json, last_opened_at = excluded.last_opened_at
  `).run(email, courseId, JSON.stringify(completed), new Date().toISOString());
  res.json({ success: true, completed });
}

export function listAnnouncements(req: Request, res: Response) {
  const rows = db.prepare("SELECT id, body, created_by, created_at FROM course_announcements WHERE course_id = ? ORDER BY id DESC LIMIT 50")
    .all(req.params.courseId) as any[];
  // Students see the author's name, not their email address
  res.json({ success: true, announcements: rows.map((r) => ({ id: r.id, body: r.body, author: userName(r.created_by), createdAt: r.created_at })) });
}

export function createAnnouncement(req: Request, res: Response) {
  const { courseId } = req.params;
  if (!courseRow(courseId)) return res.status(404).json({ error: "Course not found." });
  const result = db.prepare("INSERT INTO course_announcements (course_id, body, created_by, created_at) VALUES (?, ?, ?, ?)")
    .run(courseId, req.body.body, req.user!.email, new Date().toISOString());
  res.status(201).json({ success: true, id: Number(result.lastInsertRowid) });
}

export function deleteAnnouncement(req: Request, res: Response) {
  const result = db.prepare("DELETE FROM course_announcements WHERE id = ? AND course_id = ?").run(req.params.announcementId, req.params.courseId);
  if (!result.changes) return res.status(404).json({ error: "Announcement not found." });
  res.json({ success: true });
}

export function readDraft(req: Request, res: Response) {
  const draft = getDraft(req.params.courseId);
  res.json({
    success: true,
    draft: draft
      ? { ...describeDraft(draft), syllabus: draft.syllabus ? parseList(draft.syllabus) : null, syllabus_content: draft.syllabus_content }
      : null,
  });
}

export function publishDraft(req: Request, res: Response) {
  const { courseId } = req.params;
  const draft = getDraft(courseId);
  if (!draft) return res.status(404).json({ error: "There is no draft for this course." });
  if (describeDraft(draft).outdated) {
    return res.status(409).json({ error: "The live syllabus changed after this draft was saved. Discard the draft or ask the instructor to save it again." });
  }
  const lessons = draft.syllabus ? JSON.parse(draft.syllabus) : null;
  const problem = lessonChangeProblem(courseId, lessons);
  if (problem) return res.status(409).json({ error: problem, code: "LESSONS_IN_USE" });
  keepOriginal(courseId);
  db.prepare(`
    UPDATE courses SET syllabus_content = ?, syllabus = COALESCE(?, syllabus), syllabus_last_updated_at = ?, syllabus_last_updated_by = ?
    WHERE id = ?
  `).run(draft.syllabus_content || "", draft.syllabus, new Date().toISOString(), draft.updated_by, courseId);
  recordRevision(courseId, draft.syllabus_content, lessons, draft.updated_by, "published");
  if (Array.isArray(lessons)) syncLessonText(courseId, lessons);
  deleteDraft(courseId);
  res.json({ success: true });
}

export function discardDraft(req: Request, res: Response) {
  if (!deleteDraft(req.params.courseId).changes) return res.status(404).json({ error: "There is no draft for this course." });
  res.json({ success: true });
}

// Earlier versions of the syllabus, and what stops lessons from being moved
export function syllabusHistory(req: Request, res: Response) {
  const live = db.prepare("SELECT syllabus_last_updated_at AS at, syllabus_last_updated_by AS by FROM courses WHERE id = ?").get(req.params.courseId) as { at: string | null; by: string | null } | undefined;
  res.json({
    revisions: listRevisions(req.params.courseId),
    inUse: lessonsInUse(req.params.courseId),
    lastSaved: live?.at ? { at: live.at, byName: live.by ? userName(live.by) : null } : null,
  });
}

export function syllabusRevision(req: Request, res: Response) {
  const revision = getRevision(req.params.courseId, Number(req.params.id));
  if (!revision) return res.status(404).json({ error: "That version was not found." });
  res.json({ revision });
}
