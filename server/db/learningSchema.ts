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
    "ALTER TABLE exams ADD COLUMN max_attempts INTEGER",
    "ALTER TABLE exams ADD COLUMN opens_at TEXT",
    "ALTER TABLE exams ADD COLUMN closes_at TEXT",
    "ALTER TABLE exam_attempts ADD COLUMN late INTEGER NOT NULL DEFAULT 0",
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
    CREATE TABLE IF NOT EXISTS materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lesson_id INTEGER NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ready',
      problem TEXT,
      published INTEGER NOT NULL DEFAULT 0,
      position INTEGER NOT NULL DEFAULT 0,
      object_key TEXT,
      file_name TEXT,
      content_type TEXT,
      size_bytes INTEGER,
      mux_asset_id TEXT,
      playback_id TEXT,
      duration_seconds REAL,
      url TEXT,
      link_type TEXT,
      provider TEXT,
      legacy TEXT UNIQUE,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_by TEXT,
      updated_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_materials_lesson ON materials (lesson_id, position);
    CREATE TABLE IF NOT EXISTS material_progress (
      email TEXT NOT NULL,
      material_id INTEGER NOT NULL,
      seconds INTEGER NOT NULL DEFAULT 0,
      done INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (email, material_id)
    );
  `);

  // Links and uploads made before the materials list existed join it, still visible to learners.
  // The old rows stay where they are.
  db.exec(`
    INSERT OR IGNORE INTO materials (lesson_id, kind, title, status, published, position, url, link_type, provider, legacy, created_by, created_at)
    SELECT lesson_id, 'link', title, 'ready', 1, id, url, kind,
      CASE WHEN url LIKE 'https://drive.google.com/%' OR url LIKE 'https://docs.google.com/%' THEN 'google_drive' END,
      'resource:' || id, created_by, created_at
    FROM lesson_resources;
    INSERT OR IGNORE INTO materials (lesson_id, kind, title, status, published, position, object_key, file_name, legacy, created_by, created_at)
    SELECT id, 'file', 'Lesson document', 'ready', 1, 0, document_key, document_key, 'document:' || id, 'earlier upload', datetime('now')
    FROM lessons WHERE document_key IS NOT NULL AND document_key != '';
    INSERT OR IGNORE INTO materials (lesson_id, kind, title, status, published, position, playback_id, legacy, created_by, created_at)
    SELECT id, 'video', 'Lesson video', 'ready', 1, 0, video_playback_id, 'video:' || id, 'earlier upload', datetime('now')
    FROM lessons WHERE video_playback_id IS NOT NULL AND video_playback_id != '';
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
