// An instructor's syllabus changes to a published course wait here until an
// admin publishes them.
import db from "../db/database.js";

export interface CourseDraft {
  course_id: string;
  syllabus: string | null;
  syllabus_content: string | null;
  updated_by: string;
  updated_at: string;
}

export const getDraft = (courseId: string) =>
  db.prepare("SELECT * FROM course_drafts WHERE course_id = ?").get(courseId) as CourseDraft | undefined;

export const deleteDraft = (courseId: string) => db.prepare("DELETE FROM course_drafts WHERE course_id = ?").run(courseId);

export const isNewer = (a: string, b?: string | null) => !b || new Date(a).getTime() > new Date(b).getTime();

export const userName = (email: string) =>
  (db.prepare("SELECT name FROM users WHERE LOWER(email) = ?").get(email.toLowerCase()) as { name: string } | undefined)?.name || "Staff";

// A draft is outdated once the live syllabus has been saved after it.
export function describeDraft(draft: CourseDraft) {
  const live = db.prepare("SELECT syllabus_last_updated_at AS at FROM courses WHERE id = ?").get(draft.course_id) as { at: string | null } | undefined;
  return {
    updatedAt: draft.updated_at,
    updatedByName: userName(draft.updated_by),
    outdated: !!live?.at && isNewer(live.at, draft.updated_at),
  };
}

export const needsDraft = (role: string | undefined, courseId: string) =>
  role !== "admin" && !!db.prepare("SELECT 1 FROM courses WHERE id = ? AND is_locked = 0").get(courseId);

export function saveDraft(courseId: string, content: unknown, syllabus: unknown, email: string) {
  const at = new Date().toISOString();
  const previous = getDraft(courseId);
  db.prepare(`
    INSERT INTO course_drafts (course_id, syllabus, syllabus_content, updated_by, updated_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(course_id) DO UPDATE SET syllabus = excluded.syllabus, syllabus_content = excluded.syllabus_content,
      updated_by = excluded.updated_by, updated_at = excluded.updated_at
  `).run(courseId, Array.isArray(syllabus) ? JSON.stringify(syllabus) : previous?.syllabus ?? null, String(content || ""), email, at);
  return at;
}

// Someone else saved a draft after this editor was opened
export function draftConflict(courseId: string, email: string, openedAt?: string | null) {
  const draft = getDraft(courseId);
  if (!draft || draft.updated_by === email || describeDraft(draft).outdated) return false;
  return isNewer(draft.updated_at, openedAt);
}
