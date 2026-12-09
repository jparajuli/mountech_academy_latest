// Rules for changing a course's lesson list, and the record of earlier versions.
import db from "../db/database.js";
import { userName } from "./drafts.js";

export interface Lesson {
  chapter: string;
  title: string;
  description?: string;
}

export const LESSONS_IN_USE_MESSAGE =
  "This course already has learner progress, files, notes or exams attached to its lessons, so lessons cannot be moved or removed. You can still rename lessons and add new ones at the end.";

const parse = (json: string | null | undefined): Lesson[] => {
  try {
    const list = JSON.parse(json || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

export const liveLessons = (courseId: string) =>
  parse((db.prepare("SELECT syllabus FROM courses WHERE id = ?").get(courseId) as { syllabus: string | null } | undefined)?.syllabus);

const count = (sql: string, courseId: string) => (db.prepare(sql).get(courseId) as { n: number }).n;

// What is attached to the lessons, in plain words. Empty means lessons can be reordered freely.
export function lessonsInUse(courseId: string): string[] {
  const reasons: string[] = [];
  if (count("SELECT COUNT(*) AS n FROM course_progress WHERE course_id = ? AND completed_json NOT IN ('[]', '')", courseId)) reasons.push("Learners have completed lessons");
  if (count("SELECT COUNT(*) AS n FROM materials m JOIN lessons l ON l.id = m.lesson_id WHERE l.course_id = ?", courseId)) reasons.push("Lessons have materials");
  if (count("SELECT COUNT(*) AS n FROM lesson_resources r JOIN lessons l ON l.id = r.lesson_id WHERE l.course_id = ?", courseId)) reasons.push("Lessons have links");
  if (count("SELECT COUNT(*) AS n FROM lesson_notes t JOIN lessons l ON l.id = t.lesson_id WHERE l.course_id = ?", courseId)) reasons.push("Lessons have notes");
  if (count("SELECT COUNT(*) AS n FROM exams WHERE course_id = ? AND lesson_id IS NOT NULL", courseId)) reasons.push("Exams are tied to lessons");
  if (count("SELECT COUNT(*) AS n FROM lessons WHERE course_id = ? AND (COALESCE(document_key, '') != '' OR COALESCE(video_playback_id, '') != '')", courseId)) reasons.push("Lessons have a video or document");
  return reasons;
}

// Lessons are known by position. Removing one, or putting a lesson in another place, moves the rest.
export function movesLessons(before: Lesson[], after: Lesson[]) {
  if (after.length < before.length) return true;
  return after.some((lesson, i) => {
    const old = before[i];
    if (!old || old.title === lesson.title) return false;
    return before.some((other, j) => j !== i && other.title === lesson.title);
  });
}

// An error message when this change is not allowed, otherwise null.
export function lessonChangeProblem(courseId: string, syllabus: unknown): string | null {
  if (!Array.isArray(syllabus)) return null;
  if (!movesLessons(liveLessons(courseId), syllabus as Lesson[])) return null;
  return lessonsInUse(courseId).length ? LESSONS_IN_USE_MESSAGE : null;
}

// Lessons carry their own copy of each module's text; keep it in step. Nothing is removed.
export function syncLessonText(courseId: string, syllabus: Lesson[]) {
  const update = db.prepare("UPDATE lessons SET chapter = ?, title = ?, description = ? WHERE course_id = ? AND order_index = ?");
  const insert = db.prepare("INSERT INTO lessons (course_id, chapter, title, description, order_index) VALUES (?, ?, ?, ?, ?)");
  syllabus.forEach((m, i) => {
    const changed = update.run(m.chapter, m.title, m.description || "", courseId, i + 1).changes;
    if (!changed) insert.run(courseId, m.chapter, m.title, m.description || "", i + 1);
  });
}

export type RevisionKind = "saved" | "draft" | "published";

// Call before the first change: keeps what the syllabus was, so it can be restored.
export function keepOriginal(courseId: string) {
  if (db.prepare("SELECT 1 FROM syllabus_revisions WHERE course_id = ?").get(courseId)) return;
  const live = db.prepare("SELECT syllabus, syllabus_content, syllabus_last_updated_by AS by, syllabus_last_updated_at AS at FROM courses WHERE id = ?").get(courseId) as any;
  if (!live || !(live.syllabus || live.syllabus_content)) return;
  db.prepare("INSERT INTO syllabus_revisions (course_id, syllabus, syllabus_content, saved_by, saved_at, kind) VALUES (?, ?, ?, ?, ?, 'earlier')")
    .run(courseId, live.syllabus, live.syllabus_content || "", live.by || "", live.at || "");
}

// Keep a copy of every save
export function recordRevision(courseId: string, content: unknown, syllabus: unknown, by: string, kind: RevisionKind) {
  const json = Array.isArray(syllabus) ? JSON.stringify(syllabus) : (db.prepare("SELECT syllabus FROM courses WHERE id = ?").get(courseId) as any)?.syllabus ?? null;
  db.prepare("INSERT INTO syllabus_revisions (course_id, syllabus, syllabus_content, saved_by, saved_at, kind) VALUES (?, ?, ?, ?, ?, ?)")
    .run(courseId, json, String(content ?? ""), by, new Date().toISOString(), kind);
}

export function listRevisions(courseId: string) {
  const rows = db.prepare("SELECT id, syllabus, saved_by, saved_at, kind FROM syllabus_revisions WHERE course_id = ? ORDER BY id DESC LIMIT 50").all(courseId) as any[];
  return rows.map((r) => ({ id: r.id, kind: r.kind, savedAt: r.saved_at || null, savedByName: r.saved_by ? userName(r.saved_by) : null, lessonCount: parse(r.syllabus).length }));
}

export function getRevision(courseId: string, id: number) {
  const r = db.prepare("SELECT * FROM syllabus_revisions WHERE id = ? AND course_id = ?").get(id, courseId) as any;
  if (!r) return null;
  return { id: r.id, kind: r.kind, savedAt: r.saved_at || null, savedByName: r.saved_by ? userName(r.saved_by) : null, syllabus: parse(r.syllabus), syllabus_content: r.syllabus_content || "" };
}
