import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';

const as = (email: string) => ({ Authorization: `Bearer ${createToken({ email, name: 'x' })}` });
const admin = () => as('admin@mountech.academy');
const student = () => as('home-student@example.com');

const read = async () => (await request(app).get('/api/site/home')).body.settings;
const save = (body: object, headers: Record<string, string>) => request(app).put('/api/admin/site/home').set(headers).send(body);

let courseId: string;
const settings = (over: object = {}) => ({
  banner: { enabled: true, text: 'New course open', link: '/courses' },
  featuredCourseIds: [courseId],
  paths: { newToAi: [courseId], developer: [], dataMl: [] },
  ...over,
});

beforeAll(async () => {
  courseId = (db.prepare("SELECT id FROM courses WHERE id = 'chatgpt-prompt-engineering'").get() as any).id;
  await request(app).get('/api/auth/me').set(admin());
  await request(app).post('/api/auth/register').send({ email: 'home-student@example.com', name: 'Home Student', password: 'secret123' });
});

describe('home page settings', () => {
  it('can be read by anyone, with no banner and three real courses featured to start', async () => {
    const start = await read();
    expect(start.banner.enabled).toBe(false);
    expect(start.featuredCourseIds).toHaveLength(3);
  });

  it('cannot be changed by visitors or students', async () => {
    expect((await save(settings(), {})).status).toBe(401);
    expect((await save(settings(), student())).status).toBe(403);
    expect((await read()).featuredCourseIds).toHaveLength(3);
  });

  it('are saved by an admin, recording who did it', async () => {
    expect((await save(settings(), admin())).status).toBe(200);
    expect((await read()).featuredCourseIds).toEqual([courseId]);
    const row = db.prepare("SELECT updated_by FROM site_settings WHERE key = 'home'").get() as any;
    expect(row.updated_by).toBe('admin@mountech.academy');
  });

  it.each(['javascript:alert(1)', '//evil.example', '/\\evil.example', 'http://plain.example'])('rejects the banner link %s', async (link) => {
    expect((await save(settings({ banner: { enabled: true, text: 'x', link } }), admin())).status).toBe(400);
  });

  it('rejects a course that does not exist and an empty banner', async () => {
    expect((await save(settings({ featuredCourseIds: ['no-such-course'] }), admin())).status).toBe(400);
    expect((await save(settings({ banner: { enabled: true, text: '', link: '' } }), admin())).status).toBe(400);
  });
});

describe('public course list', () => {
  it('shows no staff email addresses and marks the built-in samples', async () => {
    db.prepare('UPDATE courses SET syllabus_last_updated_by = ?, is_locked = 0 WHERE id = ?').run('staff@mountech.academy', courseId);
    const res = await request(app).get('/api/courses');
    expect(JSON.stringify(res.body)).not.toContain('staff@mountech.academy');
    expect(res.body.courses.find((c: any) => c.id === courseId).isSample).toBe(true);
  });
});
