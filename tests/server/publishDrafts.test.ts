import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';
import { pythonFirstSteps as draft } from '../../server/data/drafts/pythonFirstSteps';

const ID = draft.courseId;
const url = `/api/admin/courses/${ID}/publish-drafts`;
const as = (email: string) => ({ Authorization: `Bearer ${createToken({ email, name: 'x' })}` });
const admin = () => as('admin@mountech.academy');
const count = (sql: string, ...args: unknown[]) => (db.prepare(sql).get(...args) as { n: number }).n;

beforeAll(async () => {
  await request(app).get('/api/auth/me').set(admin());
  await request(app).post('/api/auth/register').send({ email: 'draft-learner@example.com', name: 'draft-learner', password: 'secret123' });
  const lesson = db.prepare('SELECT id FROM lessons WHERE course_id = ? ORDER BY order_index').get(ID) as { id: number };
  db.prepare("INSERT INTO materials (lesson_id, kind, title, status, published, position, created_by, created_at) VALUES (?, 'video', 'Still processing', 'processing', 0, 99, 'x', datetime('now'))").run(lesson.id);
});

describe('publishing every draft of a course', () => {
  it('is for admins only', async () => {
    expect((await request(app).post(url)).status).toBe(401);
    expect((await request(app).post(url).set(as('draft-learner@example.com'))).status).toBe(403);
    expect(count("SELECT COUNT(*) AS n FROM lesson_notes WHERE published = 1")).toBe(0);
  });

  it('shows notes, ready materials and quizzes, and leaves unfinished uploads hidden', async () => {
    const res = await request(app).post(url).set(admin());
    expect(res.status).toBe(200);
    expect(res.body.published).toEqual({ notes: 8, materials: 11, exams: 8 });
    expect(count('SELECT COUNT(*) AS n FROM lesson_notes n JOIN lessons l ON l.id = n.lesson_id WHERE l.course_id = ? AND n.published = 1 AND n.published_by = ?', ID, 'admin@mountech.academy')).toBe(8);
    expect(count("SELECT COUNT(*) AS n FROM materials WHERE title = 'Still processing' AND published = 0")).toBe(1);
    expect(count('SELECT COUNT(*) AS n FROM exams WHERE course_id = ? AND is_published = 0', ID)).toBe(0);
  });

  it('is recorded, repeats safely and changes no other course', async () => {
    expect(count("SELECT COUNT(*) AS n FROM change_log WHERE action = 'Published all drafts of a course' AND subject = ?", ID)).toBe(1);
    const again = await request(app).post(url).set(admin());
    expect(again.body.published).toEqual({ notes: 0, materials: 0, exams: 0 });
    const other = await request(app).post('/api/admin/courses/no-such-course/publish-drafts').set(admin());
    expect(other.status).toBe(404);
  });
});
