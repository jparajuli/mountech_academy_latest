// A module's notebook, slides and other materials open for a learner once the quiz of the module before it is passed.
// This is the same rule that locks the quizzes one after another. The first module is always open.
import db from "../db/database.js";

/** True when every published quiz of the previous module has a passing attempt, or there is no previous module or quiz. */
export function previousQuizPassed(courseId: string, orderIndex: number, email: string): boolean {
  if (orderIndex <= 1) return true;
  const prev = db.prepare("SELECT id FROM lessons WHERE course_id = ? AND order_index = ?").get(courseId, orderIndex - 1) as { id: number } | undefined;
  if (!prev) return true;
  const quizzes = db.prepare("SELECT id FROM exams WHERE course_id = ? AND exam_type = 'lesson' AND lesson_id = ? AND is_published = 1").all(courseId, prev.id) as { id: number }[];
  return quizzes.every((q) => !!db.prepare("SELECT 1 FROM exam_attempts WHERE exam_id = ? AND LOWER(user_id) = ? AND passed = 1 LIMIT 1").get(q.id, email.toLowerCase()));
}

/** Is this module's material closed to this learner? Staff are never held back; callers check that first. */
export function moduleLocked(lessonId: number, email: string): boolean {
  const lesson = db.prepare("SELECT course_id, order_index FROM lessons WHERE id = ?").get(lessonId) as { course_id: string; order_index: number } | undefined;
  return !!lesson && !previousQuizPassed(lesson.course_id, lesson.order_index, email);
}
