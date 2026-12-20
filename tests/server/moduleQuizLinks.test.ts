import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';
import { pythonFirstSteps as draft } from '../../server/data/drafts/pythonFirstSteps';

// The Modules view offers "Open quiz" next to each module's quiz. The button only moves the learner to that quiz
// in the assessments list, so these tests check the two lists agree and that nothing about taking a quiz changed.
const ID = draft.courseId;
const as = (email: string) => ({ Authorization: `Bearer ${createToken({ email, name: 'x' })}` });
const admin = () => as('admin@mountech.academy');
const learner = () => as('quiz-link-learner@example.com');
const outsider = () => as('quiz-link-outsider@example.com');

beforeAll(async () => {
  await request(app).get('/api/auth/me').set(admin());
  for (const who of ['quiz-link-learner', 'quiz-link-outsider']) {
    await request(app).post('/api/auth/register').send({ email: `${who}@example.com`, name: who, password: 'secret123' });
  }
  await request(app).post(`/api/admin/courses/${ID}/publish-drafts`).set(admin());
  db.prepare('UPDATE courses SET is_locked = 0 WHERE id = ?').run(ID);
  await request(app).post('/api/enroll').set(learner()).send({ courseId: ID, courseTitle: draft.title });
});

describe('quiz links in the Modules view', () => {
  it('every module lists its quiz, and the same quiz is in the assessments list', async () => {
    const room = await request(app).get(`/api/courses/${ID}/classroom`).set(learner());
    expect(room.status).toBe(200);
    const exams = (await request(app).get(`/api/courses/${ID}/student-exams`).set(learner())).body.exams as { id: number }[];
    const listed = room.body.modules.flatMap((m: any) => m.quizzes.map((q: any) => q.id));
    expect(room.body.modules.every((m: any) => m.quizzes.length === 1)).toBe(true);
    expect(listed).toHaveLength(8);
    for (const id of listed) expect(exams.map((e) => e.id)).toContain(id);
  });

  it('the quiz rules are unchanged: a later quiz stays locked until the earlier one is passed', async () => {
    const exams = (await request(app).get(`/api/courses/${ID}/student-exams`).set(learner())).body.exams as any[];
    const lessonQuizzes = exams.filter((e) => e.exam_type === 'lesson');
    expect(lessonQuizzes.length).toBe(8);
    expect(lessonQuizzes.slice(1).every((e) => e.isLocked)).toBe(true);
    expect(lessonQuizzes[0].isLocked).toBeFalsy();
  });

  it('someone who is not enrolled still gets nothing', async () => {
    expect((await request(app).get(`/api/courses/${ID}/classroom`).set(outsider())).status).toBe(403);
    expect((await request(app).get(`/api/courses/${ID}/student-exams`).set(outsider())).status).not.toBe(200);
  });
});
