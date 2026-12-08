import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';

const as = (email: string) => ({ Authorization: `Bearer ${createToken({ email, name: 'x' })}` });
const admin = () => as('admin@mountech.academy');

const add = (body: object, headers = admin()) => request(app).post('/api/admin/users').set(headers).send(body);
const update = (body: object, headers = admin()) => request(app).put('/api/admin/users').set(headers).send(body);
const find = async (email: string) => {
  const res = await request(app).get('/api/admin/users').set(admin());
  return res.body.users.find((u: any) => u.email === email);
};
const tokenFrom = (link: string) => new URL(link).searchParams.get('resetToken')!;

let free: string;
let paid: string;

beforeAll(async () => {
  delete process.env.SMTP_HOST; // no mail in tests, so invite links come back to the admin
  db.prepare("UPDATE courses SET isPaid = 0 WHERE id = 'ai-python-for-beginners'").run(); // no course ships free
  free = (db.prepare('SELECT id FROM courses WHERE isPaid = 0 LIMIT 1').get() as any).id;
  paid = (db.prepare('SELECT id FROM courses WHERE isPaid = 1 LIMIT 1').get() as any).id;
  await request(app).get('/api/auth/me').set(admin()); // creates the admin account
});

describe('default role', () => {
  it('makes a new sign-up a student', async () => {
    await request(app).post('/api/auth/register').send({ email: 'fresh@example.com', name: 'Fresh', password: 'secret123' });
    expect(await find('fresh@example.com')).toMatchObject({ role: 'student', status: 'unverified' });
  });

  it('ignores a role sent with the sign-up', async () => {
    await request(app).post('/api/auth/register').send({ email: 'sneaky@example.com', name: 'Sneaky', password: 'secret123', role: 'admin' });
    expect(await find('sneaky@example.com')).toMatchObject({ role: 'student' });
  });
});

describe('adding a user', () => {
  it('is for admins only', async () => {
    const body = { name: 'Nope', email: 'nope@example.com', role: 'admin' };
    expect((await add(body, as('fresh@example.com'))).status).toBe(403);
  });

  it('invites them, and the link sets their own password', async () => {
    const res = await add({ name: 'Invitee', email: 'Invitee@example.com', role: 'student', courseIds: [paid] });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: 'invitee@example.com', status: 'invited', courseIds: [paid] });

    const set = await request(app)
      .post('/api/auth/reset-password-with-token')
      .send({ token: tokenFrom(res.body.inviteLink), newPassword: 'chosen-by-me' });
    expect(set.status).toBe(200);

    const login = await request(app).post('/api/auth/login').send({ email: 'invitee@example.com', password: 'chosen-by-me' });
    expect(login.status).toBe(200);
    expect(login.body.user.role).toBe('student');
    expect(await find('invitee@example.com')).toMatchObject({ status: 'active' });
  });

  it('refuses a duplicate or an unknown course without creating anything', async () => {
    expect((await add({ name: 'Again', email: 'invitee@example.com', role: 'student' })).status).toBe(409);
    expect((await add({ name: 'Ghost', email: 'ghost@example.com', role: 'student', courseIds: ['no-such'] })).status).toBe(400);
    expect(await find('ghost@example.com')).toBeUndefined();
  });
});

describe('changing access', () => {
  const email = 'mover@example.com';
  const lessons = (course: string) => request(app).get(`/api/courses/${course}/lessons`).set(as(email));

  beforeAll(async () => {
    await add({ name: 'Mover', email, role: 'student', courseIds: [free] });
  });

  it('adds and removes a student course', async () => {
    expect((await lessons(free)).status).toBe(200);
    expect((await update({ email, courseIds: [paid] })).status).toBe(200);
    expect((await lessons(free)).status).toBe(403);
    expect((await lessons(paid)).status).toBe(200);
  });

  it('keeps a completed course', async () => {
    db.prepare("UPDATE enrollments SET status = 'Completed' WHERE email = ? AND courseId = ?").run(email, paid);
    await update({ email, courseIds: [] });
    expect((await find(email)).courseIds).toEqual([paid]);
  });

  it('assigns an instructor to courses, and demotion removes them', async () => {
    await update({ email, role: 'instructor', courseIds: [free] });
    expect(await find(email)).toMatchObject({ role: 'instructor', courseIds: [free] });
    expect((await request(app).get(`/api/instructor/courses/${free}/students`).set(as(email))).status).toBe(200);

    await update({ email, role: 'student' });
    expect((await request(app).get(`/api/instructor/courses/${free}/students`).set(as(email))).status).toBe(403);
    const left = db.prepare(
      'SELECT COUNT(*) AS n FROM course_instructors ci JOIN instructor_profiles p ON p.id = ci.instructor_profile_id WHERE p.user_email = ?'
    ).get(email) as any;
    expect(left.n).toBe(0);
  });

  it('blocks a deactivated user, including an open session', async () => {
    await update({ email, active: false });
    expect((await request(app).get('/api/auth/me').set(as(email))).status).toBe(403);
    await update({ email, active: true });
    expect((await request(app).get('/api/auth/me').set(as(email))).status).toBe(200);
  });

  it('stops admins locking themselves out or overriding server settings', async () => {
    expect((await update({ email: 'admin@mountech.academy', role: 'student' })).status).toBe(400);
    expect((await update({ email: 'admin@mountech.academy', active: false })).status).toBe(400);
    await add({ name: 'Second', email: 'second@example.com', role: 'admin' });
    expect((await update({ email: 'admin@mountech.academy', role: 'student' }, as('second@example.com'))).status).toBe(400);
  });
});
