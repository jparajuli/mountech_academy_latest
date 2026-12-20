// Cohorts, who is in them, their classes and attendance, and lesson links.
import { Request, Response } from "express";
import db from "../db/database.js";
import { addCourseInstructor } from "../utils/instructors.js";
import { emailAssignedInstructors } from "../utils/notifications.js";
import { linkProvider } from "../utils/materialRules.js";
import { materialsForStaff } from "./materialController.js";
import { providerName, providerOf } from "../utils/meetings.js";
import { userName } from "../utils/drafts.js";
import { csvCell } from "./completionController.js";
import { parseAttendanceReport, ReportError } from "../utils/attendanceReport.js";
import { APPROVED, attendanceOf, cohortById, issueIfEarned, moduleList } from "../utils/completion.js";

const courseRow = (id: string) => db.prepare("SELECT id, title, delivery, syllabus FROM courses WHERE id = ?").get(id) as any;
const cohortOfCourse = (courseId: string, id: string | number) =>
  db.prepare("SELECT * FROM cohorts WHERE id = ? AND course_id = ?").get(id, courseId) as any;
const classOfCourse = (courseId: string, id: string) =>
  db.prepare("SELECT * FROM live_sessions WHERE id = ? AND course_id = ?").get(id, courseId) as any;
const count = (sql: string, ...args: unknown[]) => (db.prepare(sql).get(...args) as { n: number }).n;

const learnersOf = (courseId: string) =>
  db.prepare(`
    SELECT LOWER(email) AS email, MIN(name) AS name, MAX(cohort_id) AS cohortId
    FROM enrollments WHERE courseId = ? AND ${APPROVED}
    GROUP BY LOWER(email) ORDER BY name
  `).all(courseId) as { email: string; name: string; cohortId: number | null }[];

// The lesson row behind a module, added if the syllabus gained the module since
function lessonFor(courseId: string, position: number, chapter: string, title: string): number {
  const find = () => db.prepare("SELECT id FROM lessons WHERE course_id = ? AND order_index = ? ORDER BY id LIMIT 1").get(courseId, position) as { id: number } | undefined;
  const existing = find();
  if (existing) return existing.id;
  db.prepare("INSERT INTO lessons (course_id, chapter, title, description, order_index) VALUES (?, ?, ?, '', ?)")
    .run(courseId, chapter, title, position);
  return find()!.id;
}

// Everything the course's instructors and admins work with
export function getManage(req: Request, res: Response) {
  const course = courseRow(req.params.courseId);
  if (!course) return res.status(404).json({ error: "Course not found." });
  const isAdmin = req.user!.role === "admin";

  const cohorts = (db.prepare("SELECT id FROM cohorts WHERE course_id = ? ORDER BY start_date DESC, id DESC").all(course.id) as { id: number }[])
    .map(({ id }) => {
      const c = cohortById(id);
      return {
        id: c.id,
        name: c.name,
        startDate: c.start_date,
        endDate: c.end_date,
        seats: c.seats,
        instructorProfileId: c.instructor_profile_id,
        instructorName: c.instructor_name || "",
        taken: count(`SELECT COUNT(DISTINCT LOWER(email)) AS n FROM enrollments WHERE cohort_id = ? AND ${APPROVED}`, id),
      };
    });

  const classes = (db.prepare("SELECT id, title, start_time, end_time, cohort_id, meeting_url, meeting_provider, notes, recording_url FROM live_sessions WHERE course_id = ? ORDER BY datetime(start_time)").all(course.id) as any[])
    .map((s) => ({
      id: s.id,
      title: s.title,
      start: s.start_time,
      end: s.end_time,
      cohortId: s.cohort_id,
      meetingUrl: s.meeting_url || "",
      provider: providerName(s.meeting_provider) || (s.meeting_url ? "" : "Mountech room"),
      notes: s.notes || "",
      recordingUrl: s.recording_url || "",
      marked: count("SELECT COUNT(*) AS n FROM attendance WHERE session_id = ?", s.id),
    }));

  const modules = moduleList(course.syllabus).map((m, i) => {
    const title = String(m?.title || `Module ${i + 1}`);
    const lessonId = lessonFor(course.id, i + 1, String(m?.chapter || `Module ${i + 1}`), title);
    const notes = db.prepare("SELECT body, published FROM lesson_notes WHERE lesson_id = ?").get(lessonId) as any;
    return {
      lessonId,
      title,
      notes: notes ? { body: notes.body as string, published: notes.published === 1 } : null,
      resources: db.prepare("SELECT id, kind, title, url FROM lesson_resources WHERE lesson_id = ? ORDER BY id").all(lessonId),
      materials: materialsForStaff(lessonId),
    };
  });

  res.json({
    success: true,
    course: { id: course.id, title: course.title, delivery: course.delivery },
    cohorts,
    classes,
    modules,
    draftExams: count("SELECT COUNT(*) AS n FROM exams WHERE course_id = ? AND is_published = 0", course.id),
    learners: learnersOf(course.id),
    ...(isAdmin
      ? { instructors: db.prepare("SELECT id, full_name AS name FROM instructor_profiles ORDER BY full_name").all() }
      : {}),
  });
}

export function setDelivery(req: Request, res: Response) {
  const result = db.prepare("UPDATE courses SET delivery = ? WHERE id = ?").run(req.body.delivery, req.params.courseId);
  if (!result.changes) return res.status(404).json({ error: "Course not found." });
  res.json({ success: true, delivery: req.body.delivery });
}

// The cohort's instructor also needs to be able to manage the course.
// Returns false for an unknown profile, otherwise who is newly teaching the course.
function assignInstructor(courseId: string, profileId: number | null | undefined): number[] | false {
  if (!profileId) return [];
  if (!db.prepare("SELECT 1 FROM instructor_profiles WHERE id = ?").get(profileId)) return false;
  return addCourseInstructor(courseId, profileId) ? [profileId] : [];
}

export async function createCohort(req: Request, res: Response) {
  const { courseId } = req.params;
  if (!courseRow(courseId)) return res.status(404).json({ error: "Course not found." });
  const { name, startDate, endDate, seats, instructorProfileId } = req.body;
  const added = assignInstructor(courseId, instructorProfileId);
  if (!added) return res.status(400).json({ error: "That instructor does not exist." });

  const result = db.prepare(`
    INSERT INTO cohorts (course_id, name, start_date, end_date, seats, instructor_profile_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(courseId, name, startDate, endDate, seats, instructorProfileId ?? null, new Date().toISOString());
  res.status(201).json({ success: true, id: Number(result.lastInsertRowid), emailFailed: await emailAssignedInstructors(added, courseId) });
}

export async function updateCohort(req: Request, res: Response) {
  const { courseId, cohortId } = req.params;
  const cohort = cohortOfCourse(courseId, cohortId);
  if (!cohort) return res.status(404).json({ error: "Cohort not found." });
  const { name, startDate, endDate, seats, instructorProfileId } = req.body;

  const taken = count(`SELECT COUNT(DISTINCT LOWER(email)) AS n FROM enrollments WHERE cohort_id = ? AND ${APPROVED}`, cohort.id);
  if (seats < taken) return res.status(409).json({ error: `${taken} learners are already in this cohort.` });
  const added = assignInstructor(courseId, instructorProfileId);
  if (!added) return res.status(400).json({ error: "That instructor does not exist." });

  db.prepare("UPDATE cohorts SET name = ?, start_date = ?, end_date = ?, seats = ?, instructor_profile_id = ? WHERE id = ?")
    .run(name, startDate, endDate, seats, instructorProfileId ?? null, cohort.id);
  res.json({ success: true, emailFailed: await emailAssignedInstructors(added, courseId) });
}

export function deleteCohort(req: Request, res: Response) {
  const cohort = cohortOfCourse(req.params.courseId, req.params.cohortId);
  if (!cohort) return res.status(404).json({ error: "Cohort not found." });
  if (
    count("SELECT COUNT(*) AS n FROM enrollments WHERE cohort_id = ?", cohort.id) ||
    count("SELECT COUNT(*) AS n FROM live_sessions WHERE cohort_id = ?", cohort.id)
  ) {
    return res.status(409).json({ error: "Only an empty cohort can be removed: move its learners and remove its classes first." });
  }
  db.prepare("DELETE FROM cohorts WHERE id = ?").run(cohort.id);
  res.json({ success: true });
}

export function setLearnerCohort(req: Request, res: Response) {
  const { courseId } = req.params;
  const email = String(req.body.email).toLowerCase();
  const { cohortId } = req.body;

  if (!db.prepare(`SELECT 1 FROM enrollments WHERE LOWER(email) = ? AND courseId = ? AND ${APPROVED}`).get(email, courseId)) {
    return res.status(404).json({ error: "That learner is not registered on this course." });
  }
  if (cohortId === null) {
    db.prepare("UPDATE enrollments SET cohort_id = NULL WHERE LOWER(email) = ? AND courseId = ?").run(email, courseId);
    return res.json({ success: true });
  }
  const cohort = cohortOfCourse(courseId, cohortId);
  if (!cohort) return res.status(404).json({ error: "Cohort not found." });

  // One statement, so two admins cannot both take the last seat
  const result = db.prepare(`
    UPDATE enrollments SET cohort_id = ?
    WHERE LOWER(email) = ? AND courseId = ?
      AND (SELECT COUNT(DISTINCT LOWER(email)) FROM enrollments WHERE cohort_id = ? AND LOWER(email) != ? AND ${APPROVED}) < ?
  `).run(cohort.id, email, courseId, cohort.id, email, cohort.seats);
  if (!result.changes) return res.status(409).json({ error: "This cohort is full." });
  res.json({ success: true });
}

// Staff of the course set where a class is held, a note for learners, and the recording afterwards
export function updateClass(req: Request, res: Response) {
  const session = classOfCourse(req.params.courseId, req.params.sessionId);
  if (!session) return res.status(404).json({ error: "Class not found." });
  const { meeting_url, notes, recording_url } = req.body;
  db.prepare("UPDATE live_sessions SET meeting_url = ?, meeting_provider = ?, notes = ?, recording_url = ? WHERE id = ?")
    .run(meeting_url || null, meeting_url ? providerOf(meeting_url) : null, notes || null, recording_url || null, session.id);
  res.json({ success: true });
}

export function deleteClass(req: Request, res: Response) {
  const session = classOfCourse(req.params.courseId, req.params.sessionId);
  if (!session) return res.status(404).json({ error: "Class not found." });
  if (count("SELECT COUNT(*) AS n FROM attendance WHERE session_id = ?", session.id)) {
    return res.status(409).json({ error: "Attendance is recorded for this class, so it is kept." });
  }
  db.prepare("DELETE FROM live_sessions WHERE id = ?").run(session.id);
  res.json({ success: true });
}

// Learners who should be at a class: its cohort, or everyone for a course-wide class
const expectedAt = (session: any) =>
  learnersOf(session.course_id).filter((l) => !session.cohort_id || l.cohortId === session.cohort_id);

export function getAttendance(req: Request, res: Response) {
  const session = classOfCourse(req.params.courseId, req.params.sessionId);
  if (!session) return res.status(404).json({ error: "Class not found." });
  const marks = db.prepare("SELECT email, present, marked_by, marked_at FROM attendance WHERE session_id = ?").all(session.id) as any[];
  const joins = db.prepare("SELECT email, first_joined_at FROM class_joins WHERE session_id = ?").all(session.id) as any[];
  res.json({
    success: true,
    learners: expectedAt(session).map((l) => {
      const mark = marks.find((m) => m.email === l.email);
      return {
        email: l.email,
        name: l.name,
        present: mark ? mark.present === 1 : null,
        joinedAt: (joins.find((j) => j.email === l.email)?.first_joined_at as string) ?? null,
        markedBy: mark ? userName(mark.marked_by) : null,
        markedAt: mark ? (mark.marked_at as string) : null,
      };
    }),
  });
}

// POST /courses/:courseId/sessions/:sessionId/attendance/import - read a Google Meet or Zoom report and
// say how long each expected learner was in it. Nothing is saved: staff look at it and save the marks.
export function previewAttendanceImport(req: Request, res: Response) {
  const session = classOfCourse(req.params.courseId, req.params.sessionId);
  if (!session) return res.status(404).json({ error: "Class not found." });
  if (new Date(session.start_time).getTime() > Date.now()) {
    return res.status(409).json({ error: "A report can be read once the class has started." });
  }
  if (typeof req.body !== "string" || !req.body.trim()) return res.status(400).json({ error: "Choose the CSV file of the report." });

  let rows;
  try {
    rows = parseAttendanceReport(req.body);
  } catch (err) {
    if (err instanceof ReportError) return res.status(400).json({ error: err.message });
    throw err;
  }

  // Someone who left and came back appears on several lines
  const byEmail = new Map<string, { name: string; minutes: number }>();
  const noEmail: { name: string; minutes: number }[] = [];
  for (const r of rows) {
    if (!r.email) { noEmail.push({ name: r.name, minutes: r.minutes }); continue; }
    const seen = byEmail.get(r.email);
    byEmail.set(r.email, { name: seen?.name || r.name, minutes: (seen?.minutes ?? 0) + r.minutes });
  }

  const expected = expectedAt(session);
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const nameCount = (name: string) => expected.filter((l) => norm(l.name) === norm(name)).length;
  const found = new Map<string, { minutes: number; matchedBy: "email" | "name" }>();
  for (const l of expected) {
    const hit = byEmail.get(l.email);
    if (hit) found.set(l.email, { minutes: hit.minutes, matchedBy: "email" });
  }
  // Lines without an email are matched by name only when exactly one expected learner has that name
  const unmatched: { name: string; email: string; minutes: number }[] = [];
  for (const r of noEmail) {
    const same = expected.filter((l) => norm(l.name) === norm(r.name));
    if (r.name && same.length === 1 && nameCount(r.name) === 1) {
      const prior = found.get(same[0].email);
      found.set(same[0].email, { minutes: (prior?.minutes ?? 0) + r.minutes, matchedBy: prior?.matchedBy ?? "name" });
    } else unmatched.push({ name: r.name, email: "", minutes: r.minutes });
  }
  const expectedEmails = new Set(expected.map((l) => l.email));
  for (const [email, v] of byEmail) if (!expectedEmails.has(email)) unmatched.push({ name: v.name, email, minutes: v.minutes });

  const classMinutes = Math.max(1, Math.round((new Date(session.end_time).getTime() - new Date(session.start_time).getTime()) / 60000));
  res.json({
    success: true,
    classMinutes,
    lines: rows.length,
    learners: expected.map((l) => ({ email: l.email, name: l.name, minutes: found.get(l.email)?.minutes ?? null, matchedBy: found.get(l.email)?.matchedBy ?? null })),
    unmatchedCount: unmatched.length,
    unmatched: unmatched.slice(0, 50),
  });
}

// One row per learner and class, for the course or for one cohort
export function exportAttendance(req: Request, res: Response) {
  const course = courseRow(req.params.courseId);
  if (!course) return res.status(404).json({ error: "Course not found." });
  const cohortId = req.query.cohort ? Number(req.query.cohort) : null;
  if (req.query.cohort && !(cohortId && db.prepare("SELECT 1 FROM cohorts WHERE id = ? AND course_id = ?").get(cohortId, course.id))) {
    return res.status(400).json({ error: "That cohort is not part of this course." });
  }

  const cohortNames = new Map((db.prepare("SELECT id, name FROM cohorts WHERE course_id = ?").all(course.id) as any[]).map((c) => [c.id, c.name]));
  const sessions = (db.prepare("SELECT * FROM live_sessions WHERE course_id = ? ORDER BY datetime(start_time)").all(course.id) as any[])
    .filter((s) => !cohortId || s.cohort_id === cohortId);

  const rows: unknown[][] = [];
  for (const s of sessions) {
    const marks = db.prepare("SELECT email, present, marked_by, marked_at FROM attendance WHERE session_id = ?").all(s.id) as any[];
    const joins = db.prepare("SELECT email, first_joined_at FROM class_joins WHERE session_id = ?").all(s.id) as any[];
    for (const l of expectedAt(s)) {
      const mark = marks.find((m) => m.email === l.email);
      rows.push([
        l.name, l.email, cohortNames.get(l.cohortId) ?? "", s.title, s.start_time,
        joins.find((j) => j.email === l.email)?.first_joined_at ?? "",
        mark ? (mark.present === 1 ? "present" : "absent") : "not marked",
        mark ? mark.marked_by : "", mark ? mark.marked_at : "",
      ]);
    }
  }

  const header = ["Name", "Email", "Cohort", "Class", "Class starts (UTC)", "Opened the class link (UTC)", "Attendance", "Marked by", "Marked at (UTC)"];
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="attendance-${course.id.replace(/[^\w-]/g, "")}${cohortId ? `-cohort-${cohortId}` : ""}.csv"`);
  res.setHeader("Cache-Control", "no-store");
  res.send("\uFEFF" + [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n");
}

export function saveAttendance(req: Request, res: Response) {
  const { courseId } = req.params;
  const session = classOfCourse(courseId, req.params.sessionId);
  if (!session) return res.status(404).json({ error: "Class not found." });
  if (new Date(session.start_time).getTime() > Date.now()) {
    return res.status(409).json({ error: "Attendance can be marked once the class has started." });
  }

  const expected = new Set(expectedAt(session).map((l) => l.email));
  const marks = (req.body.marks as { email: string; present: boolean }[]).map((m) => ({ ...m, email: m.email.toLowerCase() }));
  if (marks.some((m) => !expected.has(m.email))) {
    return res.status(400).json({ error: "Someone on that list is not expected at this class." });
  }

  const upsert = db.prepare(`
    INSERT INTO attendance (session_id, email, present, marked_by, marked_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(session_id, email) DO UPDATE SET present = excluded.present, marked_by = excluded.marked_by, marked_at = excluded.marked_at
  `);
  const at = new Date().toISOString();
  const earlier = db.prepare("SELECT present FROM attendance WHERE session_id = ? AND email = ?");
  const log = db.prepare("INSERT INTO attendance_log (session_id, email, present, marked_by, marked_at) VALUES (?, ?, ?, ?, ?)");
  for (const m of marks) {
    const before = earlier.get(session.id, m.email) as { present: number } | undefined;
    if (!before || before.present !== (m.present ? 1 : 0)) log.run(session.id, m.email, m.present ? 1 : 0, req.user!.email, at);
    upsert.run(session.id, m.email, m.present ? 1 : 0, req.user!.email, at);
    issueIfEarned(m.email, courseId);
  }
  res.json({ success: true, attendance: marks.map((m) => ({ email: m.email, ...attendanceOf(m.email, session.cohort_id) })) });
}

// Written notes for a module. Learners see them only once someone publishes them.
export function saveNotes(req: Request, res: Response) {
  const { courseId, lessonId } = req.params;
  if (!db.prepare("SELECT 1 FROM lessons WHERE id = ? AND course_id = ?").get(lessonId, courseId)) {
    return res.status(404).json({ error: "Module not found." });
  }
  const { body, published } = req.body;
  db.prepare(`
    INSERT INTO lesson_notes (lesson_id, body, published, updated_by, updated_at, published_by)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(lesson_id) DO UPDATE SET body = excluded.body, published = excluded.published,
      updated_by = excluded.updated_by, updated_at = excluded.updated_at, published_by = excluded.published_by
  `).run(Number(lessonId), body, published ? 1 : 0, req.user!.email, new Date().toISOString(), published ? req.user!.email : null);
  res.json({ success: true });
}

// Shows everything still in draft for a course: written notes, finished materials and quizzes.
// Nothing is deleted; materials that are still uploading or failed are left alone.
export function publishDrafts(req: Request, res: Response) {
  const { courseId } = req.params;
  if (!db.prepare("SELECT 1 FROM courses WHERE id = ?").get(courseId)) return res.status(404).json({ error: "Course not found." });
  const now = new Date().toISOString();
  const published = db.transaction(() => {
    const notes = db.prepare(`
      UPDATE lesson_notes SET published = 1, published_by = ?, updated_at = ?
      WHERE published = 0 AND TRIM(body) <> '' AND lesson_id IN (SELECT id FROM lessons WHERE course_id = ?)
    `).run(req.user!.email, now, courseId).changes;
    const materials = db.prepare(`
      UPDATE materials SET published = 1
      WHERE published = 0 AND status = 'ready' AND lesson_id IN (SELECT id FROM lessons WHERE course_id = ?)
    `).run(courseId).changes;
    const exams = db.prepare("UPDATE exams SET is_published = 1 WHERE course_id = ? AND is_published = 0").run(courseId).changes;
    return { notes, materials, exams };
  })();
  res.json({ success: true, published });
}

// Links to a video, document or slide deck, shown under a module
export function addResource(req: Request, res: Response) {
  const { courseId, lessonId } = req.params;
  if (!db.prepare("SELECT 1 FROM lessons WHERE id = ? AND course_id = ?").get(lessonId, courseId)) {
    return res.status(404).json({ error: "Module not found." });
  }
  const { kind, title, url } = req.body;
  const result = db.prepare("INSERT INTO lesson_resources (lesson_id, kind, title, url, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(Number(lessonId), kind, title, url, req.user!.email, new Date().toISOString());
  const id = Number(result.lastInsertRowid);
  db.prepare(`
    INSERT OR IGNORE INTO materials (lesson_id, kind, title, status, published, position, url, link_type, provider, legacy, created_by, created_at)
    VALUES (?, 'link', ?, 'ready', 1, ?, ?, ?, ?, ?, ?, ?)
  `).run(Number(lessonId), title, id, url, kind, linkProvider(url), `resource:${id}`, req.user!.email, new Date().toISOString());
  res.status(201).json({ success: true, id });
}

export function removeResource(req: Request, res: Response) {
  const result = db.prepare(`
    DELETE FROM lesson_resources WHERE id = ? AND lesson_id IN (SELECT id FROM lessons WHERE course_id = ?)
  `).run(req.params.resourceId, req.params.courseId);
  if (!result.changes) return res.status(404).json({ error: "Link not found." });
  db.prepare("UPDATE materials SET published = 0 WHERE legacy = ?").run(`resource:${req.params.resourceId}`);
  res.json({ success: true });
}
