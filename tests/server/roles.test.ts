import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';

const people = {
  admin: 'admin@mountech.academy',
  teacher: 'teacher@example.com', // assigned to course A only
  student: 'enrolled@example.com', // enrolled in course A only
  outsider: 'outsider@example.com', // enrolled in nothing
};
type Who = keyof typeof people;

const as = (who: Who) => ({ Authorization: `Bearer ${createToken({ email: people[who], name: who })}` });

let lessonA = 0;
let lessonB = 0;
let examA = 0;

beforeAll(() => {
  const addUser = db.prepare(
    "INSERT OR IGNORE INTO users (email, name, passwordHash, role, isVerified, createdAt) VALUES (?, ?, 'x', ?, 1, datetime('now'))"
  );
  for (const [who, email] of Object.entries(people)) {
    addUser.run(email, who, who === 'teacher' ? 'instructor' : who === 'admin' ? 'admin' : 'student');
  }

  const columns = (db.prepare('PRAGMA table_info(courses)').all() as any[]).map((c) => c.name);
  const template = db.prepare('SELECT * FROM courses LIMIT 1').get() as any;
  for (const [id, isPaid] of [['role-a', 0], ['role-b', 0], ['role-paid', 1]] as const) {
    const row = { ...template, id, title: id, isPaid, price: isPaid ? 50 : 0, syllabus: '[]', is_locked: 0 };
    db.prepare(`INSERT INTO courses (${columns.join(',')}) VALUES (${columns.map(() => '?').join(',')})`)
      .run(...columns.map((c) => row[c]));
  }

  const addLesson = db.prepare(
    "INSERT INTO lessons (course_id, chapter, title, description, order_index) VALUES (?, 'c1', 't', 'd', 1)"
  );
  lessonA = Number(addLesson.run('role-a').lastInsertRowid);
  lessonB = Number(addLesson.run('role-b').lastInsertRowid);

  const profile = db.prepare(
    "INSERT INTO instructor_profiles (user_email, full_name, academic_title, short_bio) VALUES (?, 'T', 'T', 'T')"
  ).run(people.teacher).lastInsertRowid;
  db.prepare('INSERT INTO course_instructors (course_id, instructor_profile_id, display_order) VALUES (?, ?, 1)')
    .run('role-a', profile);

  db.prepare(
    "INSERT INTO enrollments (email, name, courseId, courseTitle, status, timestamp) VALUES (?, 's', 'role-a', 'A', 'Enrolled', datetime('now'))"
  ).run(people.student);

  const quiz = [
    { question_text: 'q1', options: ['a', 'b'], correct_answer: 'a' },
    { question_text: 'q2', options: ['a', 'b'], correct_answer: 'b' },
  ];
  examA = Number(db.prepare(
    "INSERT INTO exams (course_id, title, is_published, questions_to_display, passing_score_percentage, exam_type, quiz_data) VALUES ('role-a', 'e', 1, 2, 70, 'final', ?)"
  ).run(JSON.stringify(quiz)).lastInsertRowid);
});

describe('course materials', () => {
  const reads = (course: string, lesson: () => number) => [
    () => `/api/courses/${course}/lessons`,
    () => `/api/courses/${course}/sessions`,
    () => `/api/lessons/${lesson()}`,
    () => `/api/lessons/${lesson()}/problems`,
    () => `/api/lessons/${lesson()}/slides`,
    () => `/api/lessons/${course}/slides`,
  ];

  const expectAll = async (who: Who, urls: (() => string)[], status: number) => {
    for (const url of urls) {
      const res = await request(app).get(url()).set(as(who));
      expect(res.status, `${who} ${url()}`).toBe(status);
    }
  };

  it('opens a course to its students, its instructor and admins', async () => {
    for (const who of ['student', 'teacher', 'admin'] as const) {
      await expectAll(who, reads('role-a', () => lessonA), 200);
    }
  });

  it('closes it to people not enrolled', async () => {
    await expectAll('outsider', reads('role-a', () => lessonA), 403);
    await expectAll('student', reads('role-b', () => lessonB), 403);
  });

  it('closes other courses to an instructor, not to an admin', async () => {
    await expectAll('teacher', reads('role-b', () => lessonB), 403);
    await expectAll('admin', reads('role-b', () => lessonB), 200);
  });
});

describe('editing course materials', () => {
  const save = (who: Who, ref: string | number) =>
    request(app).post(`/api/lessons/${ref}/slides`).set(as(who)).send({ slide_content: '# x', format_type: 'markdown' });
  const configure = (who: Who, lesson: number) =>
    request(app).patch(`/api/admin/lessons/${lesson}/config`).set(as(who)).send({ youtube_channel_id: 'c' });

  it('lets an instructor edit only assigned courses', async () => {
    expect((await save('teacher', 'role-a')).status).toBe(200);
    expect((await save('teacher', 'role-b')).status).toBe(403);
    expect((await configure('teacher', lessonA)).status).toBe(200);
    expect((await configure('teacher', lessonB)).status).toBe(403);
  });

  it('lets admins edit any course and students none', async () => {
    expect((await save('admin', 'role-b')).status).toBe(200);
    expect((await save('student', 'role-a')).status).toBe(403);
    expect((await configure('student', lessonA)).status).toBe(403);
  });
});

describe('enrollment', () => {
  const post = (url: string, who: Who, courseId: string) =>
    request(app).post(url).set(as(who)).send({ courseId, courseTitle: courseId });

  it('does not open a paid course without approved payment', async () => {
    expect((await post('/api/enroll', 'outsider', 'role-paid')).status).toBe(403);
    expect((await post('/api/complete', 'outsider', 'role-paid')).status).toBe(403);
    expect((await post('/api/checkout/manual', 'outsider', 'role-paid')).status).toBe(200);
    // A pending bank transfer is still not access.
    expect((await request(app).get('/api/courses/role-paid/lessons').set(as('outsider'))).status).toBe(403);
  });

  it('tells instructors which courses they teach', async () => {
    const res = await request(app).get('/api/enrollments').set(as('teacher'));
    expect(res.body.teaching).toEqual(['role-a']);
  });
});

describe('exams', () => {
  const start = () =>
    request(app).post(`/api/courses/role-a/exams/${examA}/start`).set(as('teacher')).send({});
  const submit = (attemptId: number, body: object) =>
    request(app).post(`/api/attempts/${attemptId}/submit`).set(as('teacher')).send(body);

  it('ignores a score sent by the browser', async () => {
    const { body } = await start();
    const res = await submit(body.attemptId, { answers: [], score: 100, passed: true });
    expect(res.body).toMatchObject({ percentage: 0, passed: false });
  });

  it('counts skipped questions as wrong', async () => {
    const { body } = await start();
    const first = body.questions.find((q: any) => q.question_text === 'q1');
    const res = await submit(body.attemptId, { answers: [{ questionId: first.id, answer: 'a' }] });
    expect(res.body).toMatchObject({ percentage: 50, passed: false });
  });

  it('passes a fully correct attempt', async () => {
    const { body } = await start();
    expect(JSON.stringify(body.questions)).not.toContain('correct_answer');
    const answers = body.questions.map((q: any) => ({ questionId: q.id, answer: q.question_text === 'q1' ? 'a' : 'b' }));
    const res = await submit(body.attemptId, { answers });
    expect(res.body).toMatchObject({ percentage: 100, passed: true });
  });

  it('does not send the answer key with a chapter', async () => {
    const res = await request(app).get(`/api/courses/role-a/chapters/${lessonA}/access`).set(as('student'));
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain('correct_answer');
  });
});

describe('reviews', () => {
  it('does not publish reviewer email addresses', async () => {
    await request(app).post('/api/ratings').set(as('student')).send({ courseId: 'role-a', rating: 5, review: 'good' });
    const anonymous = await request(app).get('/api/ratings/role-a');
    expect(JSON.stringify(anonymous.body)).not.toContain('@');
    const own = await request(app).get('/api/ratings/role-a').set(as('student'));
    expect(own.body.ratings[0].isMine).toBe(true);
  });
});
