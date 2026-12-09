// Cohorts, attendance, submissions, lesson links and certificates.
// Several serverless instances may run this at once, so every step is safe to repeat.
import { newCertificateCode } from "../utils/certificateCode.js";

export function setupLearningSchema(db: any) {
  for (const statement of [
    "ALTER TABLE courses ADD COLUMN delivery TEXT NOT NULL DEFAULT 'cohort'",
    "ALTER TABLE enrollments ADD COLUMN cohort_id INTEGER",
    "ALTER TABLE live_sessions ADD COLUMN cohort_id INTEGER",
    "ALTER TABLE live_sessions ADD COLUMN meeting_url TEXT",
    "ALTER TABLE live_sessions ADD COLUMN meeting_provider TEXT",
    "ALTER TABLE live_sessions ADD COLUMN room_token TEXT",
    "ALTER TABLE live_sessions ADD COLUMN notes TEXT",
    "ALTER TABLE live_sessions ADD COLUMN recording_url TEXT",
  ]) {
    try {
      db.exec(statement);
    } catch (_) {
      // Column already there
    }
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS cohorts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id TEXT NOT NULL,
      name TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      seats INTEGER NOT NULL,
      instructor_profile_id INTEGER,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS attendance (
      session_id INTEGER NOT NULL,
      email TEXT NOT NULL,
      present INTEGER NOT NULL,
      marked_by TEXT NOT NULL,
      marked_at TEXT NOT NULL,
      PRIMARY KEY (session_id, email)
    );
    -- When a learner first opened a class link. A hint for staff, never the final mark.
    CREATE TABLE IF NOT EXISTS class_joins (
      session_id INTEGER NOT NULL,
      email TEXT NOT NULL,
      first_joined_at TEXT NOT NULL,
      PRIMARY KEY (session_id, email)
    );
    -- Every change to a mark, kept for good: the attendance table holds only the latest.
    CREATE TABLE IF NOT EXISTS attendance_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      email TEXT NOT NULL,
      present INTEGER NOT NULL,
      marked_by TEXT NOT NULL,
      marked_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id TEXT NOT NULL,
      email TEXT NOT NULL,
      kind TEXT NOT NULL,
      url TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      submitted_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'submitted',
      grade INTEGER,
      feedback TEXT NOT NULL DEFAULT '',
      graded_by TEXT,
      graded_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_submissions_lookup ON submissions(course_id, email, kind);
    CREATE TABLE IF NOT EXISTS certificates (
      code TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      course_id TEXT NOT NULL,
      learner_name TEXT NOT NULL,
      course_title TEXT NOT NULL,
      instructor_name TEXT NOT NULL DEFAULT '',
      issued_at TEXT NOT NULL,
      revoked_at TEXT,
      UNIQUE (email, course_id)
    );
    CREATE TABLE IF NOT EXISTS lesson_resources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lesson_id INTEGER NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS lesson_notes (
      lesson_id INTEGER PRIMARY KEY,
      body TEXT NOT NULL,
      published INTEGER NOT NULL DEFAULT 0,
      updated_by TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      published_by TEXT
    );
  `);

  // Certificates handed out before codes existed get one, so they can be checked too
  const earlier = db.prepare(`
    SELECT LOWER(e.email) AS email, e.courseId, e.name, e.courseTitle, e.certificate_downloaded_at AS at, c.title, c.instructorName
    FROM enrollments e LEFT JOIN courses c ON c.id = e.courseId
    WHERE e.certificate_downloaded_at IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM certificates x WHERE x.email = LOWER(e.email) AND x.course_id = e.courseId)
  `).all() as any[];
  const insert = db.prepare(`
    INSERT OR IGNORE INTO certificates (code, email, course_id, learner_name, course_title, instructor_name, issued_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  for (const e of earlier) {
    insert.run(newCertificateCode(), e.email, e.courseId, e.name, e.title || e.courseTitle, e.instructorName || "", e.at);
  }
}
