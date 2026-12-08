// Which courses an instructor profile teaches
import db from "../db/database.js";

export const MAX_INSTRUCTORS = 3;

export const profileCourseIds = (profileId: number | bigint): string[] =>
  (db.prepare("SELECT course_id FROM course_instructors WHERE instructor_profile_id = ?").all(profileId) as { course_id: string }[])
    .map((r) => r.course_id);

// Why these courses cannot be given to this person, or null if they can
export function courseProblem(courseIds: string[], current: string[] = []): string | null {
  for (const courseId of courseIds) {
    const course = db.prepare("SELECT title FROM courses WHERE id = ?").get(courseId) as { title: string } | undefined;
    if (!course) return `Unknown course: ${courseId}`;
    if (current.includes(courseId)) continue;
    const { count } = db.prepare("SELECT COUNT(*) AS count FROM course_instructors WHERE course_id = ?").get(courseId) as { count: number };
    if (count >= MAX_INSTRUCTORS) return `"${course.title}" already has ${MAX_INSTRUCTORS} instructors.`;
  }
  return null;
}

// True when the person was not already teaching the course
export function addCourseInstructor(courseId: string, profileId: number | bigint): boolean {
  return db.prepare(`
    INSERT OR IGNORE INTO course_instructors (course_id, instructor_profile_id, display_order)
    VALUES (?, ?, (SELECT COALESCE(MAX(display_order), 0) + 1 FROM course_instructors WHERE course_id = ?))
  `).run(courseId, profileId, courseId).changes > 0;
}

// Makes the profile teach exactly these courses and returns the ones that are new
export function setProfileCourses(profileId: number | bigint, courseIds: string[]): string[] {
  for (const courseId of profileCourseIds(profileId)) {
    if (!courseIds.includes(courseId)) {
      db.prepare("DELETE FROM course_instructors WHERE course_id = ? AND instructor_profile_id = ?").run(courseId, profileId);
    }
  }
  return courseIds.filter((courseId) => addCourseInstructor(courseId, profileId));
}

// What an instructor still has to fill in. Photo and LinkedIn are optional.
export function missingProfileDetails(email: string): string[] {
  const profile = db.prepare("SELECT academic_title, short_bio FROM instructor_profiles WHERE LOWER(user_email) = ?")
    .get(email.toLowerCase()) as { academic_title: string | null; short_bio: string | null } | undefined;
  const title = profile?.academic_title?.trim();
  const noBio = !profile?.short_bio?.trim();
  // "Instructor" is the placeholder title of a profile nobody has filled in yet
  return [
    ...(!title || (title === "Instructor" && noBio) ? ["your title"] : []),
    ...(noBio ? ["a short bio"] : []),
  ];
}
