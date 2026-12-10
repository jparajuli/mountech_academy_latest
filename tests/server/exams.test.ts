import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';

const as = (email: string) => ({ Authorization: `Bearer ${createToken({ email, name: 'x' })}` });
const ADMIN = 'admin@mountech.academy';
const TEACHER = 'exam-teacher@example.com';
const OTHER = 'exam-other@example.com';
const STUDENT = 'exam-student@example.com';
const course = 'exam-course';
const otherCourse = 'exam-other-course';

const Q = [
  { id: 1, question_text: 'Two plus two?', question_type: 'multiple_choice', options: ['3', '4'], correct_answer: '4', points: 1 },
  { id: 2, question_text: 'Sky is blue?', question_type: 'true_false', options: ['True', 'False'], correct_answer: 'True', points: 1 },
];
const hour = 3600_000;
const iso = (offset: number) => new Date(Date.now() + offset).toISOString();

const get = (url: string, who: string) => request(app).get(url).set(as(who));
const send = (method: 'put' | 'post' | 'delete', url: string, who: string, body?: object) => request(app)[method](url).set(as(who)).send(body);
const examBody = (extra: object = {}) => ({ title: 'Quiz', description: '', is_published: true, exam_type: 'lesson', quiz_data: Q, ...extra });
const row = (id: number) => db.prepare('SELECT * FROM exams WHERE id = ?').get(id) as any;

let examId: number;

beforeAll(async () => {
  const user = (email: string, role: string) => {
    if (!db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
      db.prepare("INSERT INTO users (email, name, passwordHash, passwordAlgorithm, role, isVerified) VALUES (?, ?, 'x', 'bcrypt', ?, 1)").run(email, email.split('@')[0], role);
    }
  };
  [[ADMIN, 'admin'], [TEACHER, 'instructor'], [OTHER, 'instructor'], [STUDENT, 'student']].forEach(([e, r]) => user(e, r));
  for (const id of [course, otherCourse]) {
    db.prepare(`INSERT INTO courses (id, title, type, difficulty, topic, description, fullDescription, instructorName, instructorTitle, duration, lessonCount,
      skillsAcquired, requirements, syllabus, thumbnailBg, thumbnailIconCode) VALUES (?, ?, 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', '1', '[]', '[]', '[]', 'x', 'x')`).run(id, id);
  }
  const profile = (email: string) => (db.prepare('SELECT id FROM instructor_profiles WHERE user_email = ?').get(email) as any)?.id
    ?? db.prepare("INSERT INTO instructor_profiles (user_email, full_name, academic_title) VALUES (?, ?, 'Instructor')").run(email, email).lastInsertRowid;
  db.prepare('INSERT INTO course_instructors (course_id, instructor_profile_id) VALUES (?, ?)').run(course, profile(TEACHER));
  db.prepare('INSERT INTO course_instructors (course_id, instructor_profile_id) VALUES (?, ?)').run(otherCourse, profile(OTHER));
  db.prepare("INSERT INTO enrollments (email, name, courseId, courseTitle, payment_status) VALUES (?, 'Student', ?, 'T', 'completed')").run(STUDENT, course);
  const created = await send('post', `/api/instructor/courses/${course}/exams`, TEACHER, { title: 'Quiz', exam_type: 'final', questions_to_display: 2, max_attempts: 2 });
  examId = created.body.examId;
  await send('put', `/api/instructor/exams/${examId}`, TEACHER, examBody({ exam_type: 'lesson', max_attempts: 2 }));
});

const start = () => send('post', `/api/courses/${course}/exams/${examId}/start`, STUDENT, {});
const finish = async (attemptId: number) => send('post', `/api/attempts/${attemptId}/submit`, STUDENT, { answers: [] });

describe('attempt limit', () => {
  it('is saved with the exam', () => {
    expect(row(examId).max_attempts).toBe(2);
  });

  it('stops a learner after the allowed attempts, counting unfinished ones', async () => {
    const first = await start();
    expect(first.status).toBe(200);
    expect((await finish(first.body.attemptId)).status).toBe(200);
    const second = await start();
    expect(second.status).toBe(200); // started, never submitted
    const third = await start();
    expect(third.status).toBe(403);
    expect(third.body.code).toBe('EXAM_NOT_AVAILABLE');
    const listed = (await get(`/api/courses/${course}/student-exams`, STUDENT)).body.exams[0];
    expect(listed.attemptsLeft).toBe(0);
    expect(listed.max_attempts).toBe(2);
  });

  it('does not apply to the people who run the course', async () => {
    expect((await send('post', `/api/courses/${course}/exams/${examId}/start`, TEACHER, {})).status).toBe(200);
    expect((await send('post', `/api/courses/${course}/exams/${examId}/start`, TEACHER, {})).status).toBe(200);
    expect((await send('post', `/api/courses/${course}/exams/${examId}/start`, TEACHER, {})).status).toBe(200);
  });

  it('is cleared with null and kept when left out', async () => {
    await send('put', `/api/instructor/exams/${examId}`, TEACHER, examBody({ exam_type: 'lesson' }));
    expect(row(examId).max_attempts).toBe(2);
    await send('put', `/api/instructor/exams/${examId}`, TEACHER, examBody({ exam_type: 'lesson', max_attempts: null }));
    expect(row(examId).max_attempts).toBeNull();
    expect((await start()).status).toBe(200);
  });

  it('rejects an attempt limit below 1', async () => {
    expect((await send('put', `/api/instructor/exams/${examId}`, TEACHER, examBody({ max_attempts: 0 }))).status).toBe(400);
  });
});

describe('open and close dates', () => {
  const setWindow = (opens_at: string | null, closes_at: string | null) =>
    send('put', `/api/instructor/exams/${examId}`, TEACHER, examBody({ exam_type: 'lesson', max_attempts: null, opens_at, closes_at }));

  it('keeps a learner out before it opens and after it closes', async () => {
    expect((await setWindow(iso(hour), iso(2 * hour))).status).toBe(200);
    const early = await start();
    expect(early.status).toBe(403);
    expect(early.body.error).toMatch(/opens on/);
    expect((await get(`/api/courses/${course}/student-exams`, STUDENT)).body.exams[0].availability).toBe('not_open');

    await setWindow(iso(-2 * hour), iso(-hour));
    const late = await start();
    expect(late.status).toBe(403);
    expect(late.body.error).toMatch(/closed on/);
    expect((await get(`/api/courses/${course}/student-exams`, STUDENT)).body.exams[0].availability).toBe('closed');
  });

  it('lets a learner in while it is open', async () => {
    await setWindow(iso(-hour), iso(hour));
    expect((await start()).status).toBe(200);
  });

  it('refuses a closing date that is not after the opening date', async () => {
    const res = await setWindow(iso(hour), iso(-hour));
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/after the opening date/);
  });

  it('is cleared with null', async () => {
    await setWindow(null, null);
    expect(row(examId).opens_at).toBeNull();
    expect(row(examId).closes_at).toBeNull();
  });
});

describe('copying an exam', () => {
  it('makes an unpublished copy with the same questions and no dates', async () => {
    await send('put', `/api/instructor/exams/${examId}`, TEACHER, examBody({ exam_type: 'lesson', max_attempts: 3, opens_at: iso(-hour), closes_at: iso(hour) }));
    const res = await send('post', `/api/instructor/exams/${examId}/duplicate`, TEACHER);
    expect(res.status).toBe(201);
    const copy = row(res.body.examId);
    expect(copy.title).toBe('Copy of Quiz');
    expect(copy.is_published).toBe(0);
    expect(copy.course_id).toBe(course);
    expect(copy.max_attempts).toBe(3);
    expect(copy.opens_at).toBeNull();
    expect(copy.closes_at).toBeNull();
    expect(JSON.parse(copy.quiz_data)).toEqual(Q);
    // the original is untouched and the copy is hidden from learners
    expect(row(examId).is_published).toBe(1);
    const listed = (await get(`/api/courses/${course}/student-exams`, STUDENT)).body.exams.map((e: any) => e.id);
    expect(listed).not.toContain(res.body.examId);
  });

  it('copies an older exam whose questions are in their own table', async () => {
    const old = db.prepare("INSERT INTO exams (course_id, title, is_published) VALUES (?, 'Old', 0)").run(course).lastInsertRowid;
    db.prepare("INSERT INTO exam_questions (exam_id, question_text, question_type, options, correct_answer, points) VALUES (?, 'Q?', 'multiple_choice', '[\"a\",\"b\"]', 'a', 2)").run(old);
    const res = await send('post', `/api/instructor/exams/${old}/duplicate`, TEACHER);
    expect(res.status).toBe(201);
    const q = JSON.parse(row(res.body.examId).quiz_data);
    expect(q).toHaveLength(1);
    expect(q[0]).toMatchObject({ question_text: 'Q?', options: ['a', 'b'], correct_answer: 'a', points: 2 });
  });

  it('is only for the people who manage that course', async () => {
    expect((await send('post', `/api/instructor/exams/${examId}/duplicate`, OTHER)).status).toBe(403);
    expect((await send('post', `/api/instructor/exams/${examId}/duplicate`, STUDENT)).status).toBe(403);
    expect((await request(app).post(`/api/instructor/exams/${examId}/duplicate`)).status).toBe(401);
    expect((await send('post', `/api/instructor/exams/99999/duplicate`, ADMIN)).status).toBe(404);
    expect((await send('post', `/api/instructor/exams/${examId}/duplicate`, ADMIN)).status).toBe(201);
  });

  it('is written to the change log', async () => {
    const copied = (db.prepare("SELECT COUNT(*) AS n FROM change_log WHERE action = 'Copied an exam'").get() as any).n;
    expect(copied).toBeGreaterThanOrEqual(2);
  });
});

describe('time limit', () => {
  const startedMinutesAgo = (attemptId: number, minutes: number) =>
    db.prepare("UPDATE exam_attempts SET started_at = datetime('now', ?) WHERE id = ?").run(`-${minutes} minutes`, attemptId);
  const perfect = [{ questionId: 1, answer: '4' }, { questionId: 2, answer: 'True' }];
  const sit = async (minutes: number) => {
    await send('put', `/api/instructor/exams/${examId}`, TEACHER, examBody({ exam_type: 'lesson', max_attempts: null, opens_at: null, closes_at: null, duration_minutes: 10, passing_score_percentage: 50 }));
    const started = await start();
    startedMinutesAgo(started.body.attemptId, minutes);
    return send('post', `/api/attempts/${started.body.attemptId}/submit`, STUDENT, { answers: perfect });
  };

  it('passes an attempt handed in on time', async () => {
    const res = await sit(9);
    expect(res.body.late).toBe(false);
    expect(res.body.passed).toBe(true);
  });

  it('allows a short grace period for the network', async () => {
    const res = await sit(11); // 10 minutes plus 1 of the 2 allowed
    expect(res.body.late).toBe(false);
    expect(res.body.passed).toBe(true);
  });

  it('marks and keeps the answers of a late attempt, but it cannot pass', async () => {
    const res = await sit(13);
    expect(res.status).toBe(200);
    expect(res.body.late).toBe(true);
    expect(res.body.percentage).toBe(100);
    expect(res.body.passed).toBe(false);
    const saved = db.prepare('SELECT score, passed, late, completed_at FROM exam_attempts WHERE id = ?').get(res.body.attempt.id) as any;
    expect(saved).toMatchObject({ score: 100, passed: 0, late: 1 });
    expect(saved.completed_at).toBeTruthy();
  });

  it('tells the learner which of their attempts were late', async () => {
    const exams = (await get(`/api/courses/${course}/student-exams`, STUDENT)).body.exams;
    const attempts = exams.find((e: any) => e.id === examId).attempts;
    expect(attempts.some((a: any) => a.late === 1)).toBe(true);
    expect(attempts.some((a: any) => a.late === 0)).toBe(true);
  });

  it('shows staff which attempts were late', async () => {
    const body = (await get('/api/admin/students/overview', ADMIN)).body;
    const dossiers = body.students || body.dossiers || body;
    expect(JSON.stringify(dossiers)).toContain('"late":true');
  });
});
