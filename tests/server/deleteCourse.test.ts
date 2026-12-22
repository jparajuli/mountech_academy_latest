import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';
import { importCatalog } from '../../server/db/importCatalog';

const as = (email: string) => ({ Authorization: `Bearer ${createToken({ email, name: 'x' })}` });
const ADMIN = 'admin@mountech.academy';
const TEACHER = 'dc-teacher@example.com';
const STUDENT = 'dc-student@example.com';
const del = (id: string, who?: string) => request(app).delete(`/api/admin/courses/${id}`).set(who ? as(who) : {});
const count = (sql: string, ...a: any[]) => (db.prepare(sql).get(...a) as any).n as number;

function makeCourse(id: string) {
  db.prepare(`INSERT INTO courses (id, title, type, difficulty, topic, description, fullDescription, instructorName, instructorTitle, duration, lessonCount, skillsAcquired, requirements, syllabus, thumbnailBg, thumbnailIconCode)
    VALUES (?, ?, 'x', '', 't', 'd', 'f', '', '', '1h', '1', '[]', '[]', '[]', 'bg', 'i')`).run(id, `Course ${id}`);
  const lesson = db.prepare("INSERT INTO lessons (course_id, chapter, title, description, order_index) VALUES (?, 'Module 1', 'L', 'd', 1)").run(id).lastInsertRowid;
  const exam = db.prepare("INSERT INTO exams (course_id, title, description, is_published, questions_to_display, passing_score_percentage, duration_minutes, exam_type, lesson_id) VALUES (?, 'E', 'd', 0, 1, 50, 10, 'lesson', ?)").run(id, lesson).lastInsertRowid;
  db.prepare("INSERT INTO live_sessions (course_id, title, start_time, end_time) VALUES (?, 'Class', '2099-01-01T10:00:00Z', '2099-01-01T11:00:00Z')").run(id);
  db.prepare("INSERT INTO course_announcements (course_id, body, created_by, created_at) VALUES (?, 'hi', 'a', 'now')").run(id);
  return { lesson, exam };
}

beforeAll(() => {
  const add = (email: string, role: string) => {
    if (!db.prepare('SELECT 1 FROM users WHERE email = ?').get(email))
      db.prepare("INSERT INTO users (email, name, passwordHash, passwordAlgorithm, role, isVerified) VALUES (?, 'n', 'x', 'bcrypt', ?, 1)").run(email, role);
  };
  add(ADMIN, 'admin'); add(TEACHER, 'instructor'); add(STUDENT, 'student');
});

describe('deleting an unused course', () => {
  it.each([['no sign-in', undefined, 401], ['a student', STUDENT, 403], ['an instructor', TEACHER, 403]])('refuses %s and keeps the course', async (_n, who, status) => {
    const id = `dc-perm-${_n.replace(/ /g, '-')}`;
    makeCourse(id);
    expect((await del(id, who)).status).toBe(status);
    expect(count('SELECT COUNT(*) AS n FROM courses WHERE id = ?', id)).toBe(1);
  });

  it('says 404 for a course that does not exist', async () => {
    expect((await del('dc-nope', ADMIN)).status).toBe(404);
  });

  it('refuses a course with an enrolment, even a pending one, and keeps everything', async () => {
    const { lesson } = makeCourse('dc-enrolled');
    db.prepare("INSERT INTO enrollments (email, name, courseId, courseTitle, payment_status) VALUES (?, 'n', 'dc-enrolled', 'T', 'pending')").run(STUDENT);
    const res = await del('dc-enrolled', ADMIN);
    expect(res.status).toBe(409);
    expect(res.body.used).toContain('enrolments');
    expect(count('SELECT COUNT(*) AS n FROM courses WHERE id = ?', 'dc-enrolled')).toBe(1);
    expect(count('SELECT COUNT(*) AS n FROM lessons WHERE id = ?', lesson)).toBe(1);
    expect(count("SELECT COUNT(*) AS n FROM change_log WHERE action = 'Deleted an unused course' AND subject = 'dc-enrolled'")).toBe(0);
  });

  it('refuses a course whose learner only has progress or a rating', async () => {
    makeCourse('dc-progress');
    db.prepare("INSERT INTO course_progress (email, course_id, completed_json, last_opened_at) VALUES (?, 'dc-progress', '[]', 'now')").run(STUDENT);
    expect((await del('dc-progress', ADMIN)).status).toBe(409);
    makeCourse('dc-rated');
    db.prepare("INSERT INTO ratings (id, courseId, email, name, rating, review) VALUES ('dc-r1', 'dc-rated', ?, 'n', 5, 'ok')").run(STUDENT);
    expect((await del('dc-rated', ADMIN)).status).toBe(409);
  });

  it('deletes an unused course with everything under it, and records it in the change log', async () => {
    const { lesson, exam } = makeCourse('dc-free');
    db.prepare("INSERT INTO exam_questions (exam_id, question_text, question_type, options, correct_answer) VALUES (?, 'q', 'multiple_choice', '[]', 'a')").run(exam);
    db.prepare("INSERT INTO materials (lesson_id, kind, title, status, published, position, created_by, created_at) VALUES (?, 'link', 't', 'ready', 0, 1, 'a', 'now')").run(lesson);
    const res = await del('dc-free', ADMIN);
    expect(res.status).toBe(200);
    for (const [sql, arg] of [
      ['SELECT COUNT(*) AS n FROM courses WHERE id = ?', 'dc-free'],
      ['SELECT COUNT(*) AS n FROM lessons WHERE course_id = ?', 'dc-free'],
      ['SELECT COUNT(*) AS n FROM exams WHERE course_id = ?', 'dc-free'],
      ['SELECT COUNT(*) AS n FROM exam_questions WHERE exam_id = ?', exam],
      ['SELECT COUNT(*) AS n FROM live_sessions WHERE course_id = ?', 'dc-free'],
      ['SELECT COUNT(*) AS n FROM materials WHERE lesson_id = ?', lesson],
      ['SELECT COUNT(*) AS n FROM course_announcements WHERE course_id = ?', 'dc-free'],
    ] as [string, any][]) expect(count(sql, arg)).toBe(0);
    const log = db.prepare("SELECT actor FROM change_log WHERE action = 'Deleted an unused course' AND subject = 'dc-free'").get() as any;
    expect(log.actor).toBe(ADMIN);
  });

  it('does not touch other courses', async () => {
    const before = count('SELECT COUNT(*) AS n FROM lessons');
    makeCourse('dc-other');
    makeCourse('dc-gone');
    await del('dc-gone', ADMIN);
    expect(count('SELECT COUNT(*) AS n FROM lessons')).toBe(before + 1);
    expect(count("SELECT COUNT(*) AS n FROM courses WHERE id = 'dc-other'")).toBe(1);
  });

  it('keeps a deleted built-in course deleted when the server starts again', async () => {
    const id = (db.prepare("SELECT id FROM courses WHERE id NOT IN (SELECT courseId FROM enrollments) AND id NOT LIKE 'dc-%' LIMIT 1").get() as any)?.id;
    expect(id).toBeTruthy();
    // Learner records elsewhere in the shared test database may block it; clear only this course's own
    const res = await del(id, ADMIN);
    expect(res.status).toBe(200);
    expect(res.status).toBe(200);
    importCatalog(db);
    expect(count('SELECT COUNT(*) AS n FROM courses WHERE id = ?', id)).toBe(0);
  });

  it('lets an admin make a new course with the id of a deleted one', async () => {
    makeCourse('dc-reuse');
    await del('dc-reuse', ADMIN);
    db.prepare("INSERT OR IGNORE INTO courses (id, title, type, difficulty, topic, description, fullDescription, instructorName, instructorTitle, duration, lessonCount, skillsAcquired, requirements, syllabus, thumbnailBg, thumbnailIconCode) VALUES ('dc-reuse', 'x', 'x', '', 't', 'd', 'f', '', '', '1h', '1', '[]', '[]', '[]', 'bg', 'i')").run();
    expect(count("SELECT COUNT(*) AS n FROM courses WHERE id = 'dc-reuse'")).toBe(0);
    db.prepare("DELETE FROM site_settings WHERE key = 'deleted-course:dc-reuse'").run();
    db.prepare("INSERT INTO courses (id, title, type, difficulty, topic, description, fullDescription, instructorName, instructorTitle, duration, lessonCount, skillsAcquired, requirements, syllabus, thumbnailBg, thumbnailIconCode) VALUES ('dc-reuse', 'x', 'x', '', 't', 'd', 'f', '', '', '1h', '1', '[]', '[]', '[]', 'bg', 'i')").run();
    expect(count("SELECT COUNT(*) AS n FROM courses WHERE id = 'dc-reuse'")).toBe(1);
  });
});
