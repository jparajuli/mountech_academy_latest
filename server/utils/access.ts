// Who may see or manage a course. Admins can do both everywhere; instructors
// manage only the courses they are assigned to; students see only the courses
// they are enrolled in.
import db from "../db/database.js";

export interface AccessUser {
  email: string;
  role?: string;
}

const normalize = (email: string) => email.trim().toLowerCase();

export function teachingCourseIds(user: AccessUser): string[] {
  if (user.role !== "instructor") return [];
  const rows = db.prepare(`
    SELECT ci.course_id
    FROM course_instructors ci
    JOIN instructor_profiles ip ON ip.id = ci.instructor_profile_id
    WHERE LOWER(ip.user_email) = ?
  `).all(normalize(user.email)) as { course_id: string }[];
  return rows.map((r) => r.course_id);
}

export function canManageCourse(user: AccessUser, courseId: string): boolean {
  return user.role === "admin" || teachingCourseIds(user).includes(courseId);
}

export function isEnrolled(user: AccessUser, courseId: string): boolean {
  return !!db.prepare(`
    SELECT 1 FROM enrollments
    WHERE LOWER(email) = ? AND courseId = ? AND (payment_status IS NULL OR payment_status != 'pending')
  `).get(normalize(user.email), courseId);
}

export function canViewCourse(user: AccessUser, courseId: string): boolean {
  return canManageCourse(user, courseId) || isEnrolled(user, courseId);
}

// Some classroom URLs carry a lesson id, others the course id itself.
export function courseIdFromRef(ref: string): string | undefined {
  const lesson = db.prepare("SELECT course_id FROM lessons WHERE id = ?").get(ref) as { course_id: string } | undefined;
  if (lesson) return lesson.course_id;
  const course = db.prepare("SELECT id FROM courses WHERE id = ?").get(ref) as { id: string } | undefined;
  return course?.id;
}
