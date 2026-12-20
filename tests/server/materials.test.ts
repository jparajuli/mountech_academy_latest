import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';
import { importDrafts, DRAFTS } from '../../server/db/importDrafts';
import { completionStatus } from '../../server/utils/completion';
import { agenticAi } from '../../server/data/drafts/agenticAi';

const { courseId: COURSE_ID, modules: MODULES } = agenticAi;

const as = (email: string) => ({ Authorization: `Bearer ${createToken({ email, name: 'x' })}` });
const admin = () => as('admin@mountech.academy');
const learner = () => as('notes-learner@example.com');
const stranger = () => as('notes-stranger@example.com');

const lessonId = () => (db.prepare('SELECT id FROM lessons WHERE course_id = ? AND order_index = 1').get(COURSE_ID) as any).id as number;
const final = () => db.prepare("SELECT * FROM exams WHERE course_id = ? AND exam_type = 'final'").get(COURSE_ID) as any;
const classroom = async () => (await request(app).get(`/api/courses/${COURSE_ID}/classroom`).set(learner())).body;
const setFinal = (published: boolean, headers = admin()) =>
  request(app).put(`/api/instructor/exams/${final().id}`).set(headers).send({
    title: final().title, is_published: published, questions_to_display: 10, passing_score_percentage: 70, exam_type: 'final',
  });

beforeAll(async () => {
  await request(app).get('/api/auth/me').set(admin());
  for (const name of ['notes-learner', 'notes-stranger']) {
    await request(app).post('/api/auth/register').send({ email: `${name}@example.com`, name, password: 'secret123' });
  }
  db.prepare('INSERT INTO enrollments (email, name, courseId, courseTitle, timestamp) VALUES (?, ?, ?, ?, ?)')
    .run('notes-learner@example.com', 'notes-learner', COURSE_ID, 'x', new Date().toISOString());
});

describe('pilot drafts', () => {
  it('arrive once for each course, unpublished, matched to its modules', () => {
    importDrafts(db);
    for (const { courseId, modules, finalExam } of DRAFTS) {
      const exams = db.prepare('SELECT * FROM exams WHERE course_id = ?').all(courseId) as any[];
      expect(exams, courseId).toHaveLength(modules.filter((m) => m.quiz).length + (finalExam?.length ? 1 : 0));
      expect(exams.every((e) => e.is_published === 0)).toBe(true);
      const notes = db.prepare('SELECT n.published FROM lesson_notes n JOIN lessons l ON l.id = n.lesson_id WHERE l.course_id = ?').all(courseId) as any[];
      expect(notes.map((n) => n.published), courseId).toEqual(modules.map(() => 0));
      expect(modules.every((m) => m.notes.length <= 20000)).toBe(true);
      for (const [question, options, answer] of [...modules.flatMap((m) => m.quiz ?? []), ...(finalExam ?? [])]) {
        expect(new Set(options).size, question).toBe(4);
        expect(options[answer], question).toBeTruthy();
      }
    }
  });

  it('do not keep the right answer in one place', () => {
    for (const { courseId } of DRAFTS) {
      const rows = db.prepare('SELECT q.options, q.correct_answer FROM exam_questions q JOIN exams e ON e.id = q.exam_id WHERE e.course_id = ?').all(courseId) as any[];
      const places = rows.map((r) => JSON.parse(r.options).indexOf(r.correct_answer));
      expect(places).not.toContain(-1);
      for (const place of [0, 1, 2, 3]) expect(places.filter((p) => p === place).length).toBe(places.length / 4);
    }
  });

  it('are not shown to a learner and do not hold back a certificate', async () => {
    expect((await classroom()).modules.every((m: any) => m.notes === '' && m.quizzes.length === 0)).toBe(true);
    const exams = (await request(app).get(`/api/courses/${COURSE_ID}/student-exams`).set(learner())).body.exams;
    expect(exams).toEqual([]);
    expect(completionStatus('notes-learner@example.com', COURSE_ID)!.checks.map((c) => c.key)).not.toContain('exam');
  });
});

describe('lesson notes', () => {
  const save = (headers: Record<string, string>, published: boolean) =>
    request(app).put(`/api/courses/${COURSE_ID}/lessons/${lessonId()}/notes`).set(headers).send({ body: 'Checked notes', published });

  it('can be written only by the course staff', async () => {
    expect((await save(learner(), true)).status).toBe(403);
    expect((await save(stranger(), true)).status).toBe(403);
    expect((await save({}, true)).status).toBe(401);
  });

  it('reach learners once published, and leave again when unpublished', async () => {
    expect((await save(admin(), true)).status).toBe(200);
    expect((await classroom()).modules[0].notes).toBe('Checked notes');
    await save(admin(), false);
    expect((await classroom()).modules[0].notes).toBe('');
  });
});

describe('the final exam', () => {
  it('cannot be published by a learner, or published with no questions', async () => {
    expect((await setFinal(true, learner())).status).toBe(403);
    const empty = await request(app).post(`/api/instructor/courses/${COURSE_ID}/exams`).set(admin())
      .send({ title: 'Empty', is_published: true, exam_type: 'final' });
    expect(empty.status).toBe(201);
    expect(db.prepare('SELECT is_published FROM exams WHERE id = ?').get(empty.body.examId)).toMatchObject({ is_published: 0 });
    const publish = await request(app).put(`/api/instructor/exams/${empty.body.examId}`).set(admin()).send({ title: 'Empty', is_published: true });
    expect(publish.status).toBe(400);
  });

  it('is needed for the certificate once published', async () => {
    expect((await setFinal(true)).status).toBe(200);
    const check = () => completionStatus('notes-learner@example.com', COURSE_ID)!.checks.find((c) => c.key === 'exam');
    expect(check()).toMatchObject({ met: false, detail: 'Not passed yet' });

    const completedLessons = MODULES.map((_, i) => i);
    const started = await request(app).post(`/api/courses/${COURSE_ID}/exams/${final().id}/start`).set(learner()).send({ completedLessons });
    expect(started.status).toBe(200);
    expect(JSON.stringify(started.body.questions)).not.toContain('correct_answer');
    const answers = started.body.questions.map((q: any) => ({
      questionId: q.id,
      answer: (db.prepare('SELECT correct_answer FROM exam_questions WHERE id = ?').get(q.id) as any).correct_answer,
    }));
    const graded = await request(app).post(`/api/attempts/${started.body.attemptId}/submit`).set(learner()).send({ answers });
    expect(graded.body).toMatchObject({ passed: true, percentage: 100 });
    expect(check()).toMatchObject({ met: true });
  });

  it('is kept, with its results, once someone has taken it', async () => {
    const res = await request(app).delete(`/api/instructor/exams/${final().id}`).set(admin());
    expect(res.status).toBe(409);
    expect(final()).toBeTruthy();
  });
});

describe('a module quiz', () => {
  it('asks only for earlier modules and can be retaken without waiting', async () => {
    const quiz = db.prepare('SELECT * FROM exams WHERE course_id = ? AND lesson_id = ?').get(COURSE_ID, lessonId()) as any;
    db.prepare('UPDATE exams SET is_published = 1 WHERE id = ?').run(quiz.id);
    const start = () => request(app).post(`/api/courses/${COURSE_ID}/exams/${quiz.id}/start`).set(learner()).send({ completedLessons: [] });
    expect((await start()).status).toBe(200);
    expect((await start()).status).toBe(200);
  });
});

describe('placeholder coding exercises', () => {
  it('are no longer given to any course', () => {
    expect(db.prepare('SELECT COUNT(*) AS n FROM lesson_problems').get()).toMatchObject({ n: 0 });
  });
});
