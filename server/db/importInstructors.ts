// Adds the instructor profiles in INSTRUCTOR_SEEDS, once each. Anything an admin or the instructor already
// wrote is left alone. The person gets an account that has no password: they sign in with Google or ask for a reset.
import { INSTRUCTOR_SEEDS } from "../data/instructorProfiles";

const MAX_INSTRUCTORS = 3;

export function importInstructors(db: any) {
  for (const seed of INSTRUCTOR_SEEDS) {
    const claim = db.prepare("INSERT OR IGNORE INTO site_settings (key, value, updated_by, updated_at) VALUES (?, '1', 'system', ?)")
      .run(`instructor:${seed.key}`, new Date().toISOString());
    if (!claim.changes) continue;

    const email = seed.email.toLowerCase();
    const user = db.prepare("SELECT role FROM users WHERE LOWER(email) = ?").get(email) as { role: string } | undefined;
    if (!user) {
      db.prepare("INSERT INTO users (email, name, passwordHash, passwordAlgorithm, role, isVerified) VALUES (?, ?, '', 'bcrypt', 'instructor', 0)")
        .run(email, seed.fullName);
    } else if (user.role === "student") {
      db.prepare("UPDATE users SET role = 'instructor' WHERE LOWER(email) = ?").run(email);
    }

    let profile = db.prepare("SELECT id FROM instructor_profiles WHERE LOWER(user_email) = ?").get(email) as { id: number } | undefined;
    if (!profile) {
      const added = db.prepare("INSERT INTO instructor_profiles (user_email, full_name, academic_title, short_bio) VALUES (?, ?, ?, ?)")
        .run(email, seed.fullName, seed.academicTitle, seed.shortBio);
      profile = { id: Number(added.lastInsertRowid) };
    }

    for (const courseId of seed.courseIds) {
      if (!db.prepare("SELECT 1 FROM courses WHERE id = ?").get(courseId)) continue;
      const { count } = db.prepare("SELECT COUNT(*) AS count FROM course_instructors WHERE course_id = ?").get(courseId) as { count: number };
      if (count >= MAX_INSTRUCTORS) continue;
      db.prepare(`
        INSERT OR IGNORE INTO course_instructors (course_id, instructor_profile_id, display_order)
        VALUES (?, ?, (SELECT COALESCE(MAX(display_order), 0) + 1 FROM course_instructors WHERE course_id = ?))
      `).run(courseId, profile.id, courseId);
    }
  }
}
