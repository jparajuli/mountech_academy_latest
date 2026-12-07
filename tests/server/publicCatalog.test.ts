import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';
import { courses as samples } from '../../src/courses';

const admin = () => ({ Authorization: `Bearer ${createToken({ email: 'admin@mountech.academy', name: 'x' })}` });
const AGENTIC = 'agentic-ai-multi-agent-systems';
const read = (headers: Record<string, string> = {}) => request(app).get('/api/public/courses').set(headers);

beforeAll(async () => {
  await request(app).get('/api/auth/me').set(admin());
});

describe('the course list for mountech.com.np', () => {
  it('can be read by another website without signing in', async () => {
    const res = await read({ Origin: 'https://mountech.com.np' });
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('*');
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
    expect(res.body.courses).toHaveLength(24);
  });

  it('gives each course a stable address and only course details', async () => {
    const course = (await read()).body.courses.find((c: any) => c.id === AGENTIC);
    expect(course.url).toMatch(new RegExp(`/courses/${AGENTIC}$`));
    expect(course.fee).toBe('NPR 10,000 / USD 100');
    expect(Object.keys(course).sort()).toEqual(
      ['category', 'details', 'duration', 'fee', 'id', 'instructor', 'modules', 'outcomes', 'requirements', 'summary', 'title', 'type', 'url'],
    );
    expect(JSON.stringify(course)).not.toContain('@');
  });

  it('is read-only', async () => {
    for (const method of ['post', 'put', 'patch', 'delete'] as const) {
      expect((await request(app)[method]('/api/public/courses').send({})).status).toBe(404);
    }
  });

  it('leaves out hidden courses, even for an admin, and samples published again', async () => {
    await request(app).patch(`/api/admin/courses/${AGENTIC}/lock`).set(admin()).send({ is_locked: true });
    db.prepare('UPDATE courses SET is_locked = 0 WHERE id = ?').run(samples[0].id);
    const ids = (await read(admin())).body.courses.map((c: any) => c.id);
    expect(ids).not.toContain(AGENTIC);
    expect(ids).not.toContain(samples[0].id);
    await request(app).patch(`/api/admin/courses/${AGENTIC}/lock`).set(admin()).send({ is_locked: false });
  });

  it("shows an admin's edit", async () => {
    db.prepare('UPDATE courses SET title = ?, price_label = ? WHERE id = ?').run('Agents in Practice', 'NPR 12,000', AGENTIC);
    const course = (await read()).body.courses.find((c: any) => c.id === AGENTIC);
    expect(course).toMatchObject({ title: 'Agents in Practice', fee: 'NPR 12,000' });
  });
});
