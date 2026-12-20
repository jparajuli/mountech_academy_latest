import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';
import { pythonFirstSteps as draft } from '../../server/data/drafts/pythonFirstSteps';

// A module's notebook and slides open once the quiz of the module before it is passed (the first module is always open).
const ID = draft.courseId;
const as = (email: string) => ({ Authorization: `Bearer ${createToken({ email, name: 'x' })}` });
const admin = () => as('admin@mountech.academy');
const asha = () => as('asha-lock@example.com');
const binod = () => as('binod-lock@example.com');

const room = async (who: () => Record<string, string>) => (await request(app).get(`/api/courses/${ID}/classroom`).set(who())).body;
const itemOf = (moduleIndex: number) => db.prepare(`
  SELECT m.id FROM materials m JOIN lessons l ON l.id = m.lesson_id WHERE l.course_id = ? AND l.order_index = ? AND m.title = 'Lecture slides'
`).get(ID, moduleIndex + 1) as { id: number };
const open = (who: () => Record<string, string>, moduleIndex: number) => request(app).get(`/api/courses/${ID}/materials/${itemOf(moduleIndex).id}/open`).set(who());
const progress = (who: () => Record<string, string>, moduleIndex: number) =>
  request(app).put(`/api/courses/${ID}/materials/${itemOf(moduleIndex).id}/progress`).set(who()).send({ seconds: 0, done: true });
const pass = (email: string, moduleIndex: number) => {
  const quiz = db.prepare("SELECT e.id FROM exams e JOIN lessons l ON l.id = e.lesson_id WHERE e.course_id = ? AND l.order_index = ? AND e.is_published = 1").get(ID, moduleIndex + 1) as { id: number };
  db.prepare("INSERT INTO exam_attempts (exam_id, user_id, score, passed, completed_at) VALUES (?, ?, 90, 1, datetime('now'))").run(quiz.id, email);
};

beforeAll(async () => {
  await request(app).get('/api/auth/me').set(admin());
  for (const who of ['asha-lock', 'binod-lock']) {
    await request(app).post('/api/auth/register').send({ email: `${who}@example.com`, name: who, password: 'secret123' });
  }
  await request(app).post(`/api/admin/courses/${ID}/publish-drafts`).set(admin());
  db.prepare('UPDATE courses SET is_locked = 0 WHERE id = ?').run(ID);
  for (const who of [asha, binod]) await request(app).post('/api/enroll').set(who()).send({ courseId: ID, courseTitle: draft.title });
});

describe('notebook and slides open one module at a time', () => {
  it('shows the first module and holds back every later one', async () => {
    const modules = (await room(asha)).modules;
    expect(modules).toHaveLength(8);
    expect(modules[0].locked).toBe(false);
    expect(modules[0].materials.length).toBeGreaterThan(0);
    for (const m of modules.slice(1)) {
      expect(m.locked).toBe(true);
      expect(m.materials).toEqual([]);
      expect(m.lockedReason).toContain('Pass the quiz for');
    }
    expect(modules[1].lockedReason).toContain(draft.modules[0].title);
  });

  it('the server refuses to open or mark an item in a locked module', async () => {
    expect((await open(asha, 0)).status).toBe(200);
    expect((await open(asha, 1)).status).toBe(403);
    expect((await open(asha, 5)).status).toBe(403);
    expect((await progress(asha, 1)).status).toBe(403);
    expect(db.prepare("SELECT COUNT(*) AS n FROM material_progress WHERE email = 'asha-lock@example.com' AND material_id = ?").get(itemOf(1).id)).toEqual({ n: 0 });
  });

  it('opens the next module once the quiz before it is passed, and no further', async () => {
    pass('asha-lock@example.com', 0);
    const modules = (await room(asha)).modules;
    expect(modules[1].locked).toBe(false);
    expect(modules[1].materials.length).toBeGreaterThan(0);
    expect(modules[2].locked).toBe(true);
    expect((await open(asha, 1)).status).toBe(200);
    expect((await progress(asha, 1)).status).toBe(200);
    expect((await open(asha, 2)).status).toBe(403);
  });

  it('is per learner', async () => {
    expect((await room(binod)).modules[1].locked).toBe(true);
    expect((await open(binod, 1)).status).toBe(403);
  });

  it('does not hold back staff, and marking a module done does not open the next one', async () => {
    expect((await open(admin, 6)).status).toBe(200);
    expect((await room(admin)).modules.every((m: any) => m.locked === false)).toBe(true);
    await request(app).put(`/api/courses/${ID}/progress`).set(binod()).send({ completed: [0] });
    expect((await room(binod)).modules[1].locked).toBe(true);
  });
});
