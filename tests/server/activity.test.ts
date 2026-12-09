import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';

const as = (email: string) => ({ Authorization: `Bearer ${createToken({ email, name: 'x' })}` });
const ADMIN = 'admin@mountech.academy';
const TEACHER = 'act-teacher@example.com';
const STUDENT = 'act-student@example.com';
const get = (url: string, who?: string) => request(app).get(url).set(who ? as(who) : {});

beforeAll(() => {
  const add = (email: string, role: string) => {
    if (!db.prepare('SELECT 1 FROM users WHERE email = ?').get(email))
      db.prepare("INSERT INTO users (email, name, passwordHash, passwordAlgorithm, role, isVerified) VALUES (?, ?, 'x', 'bcrypt', ?, 1)").run(email, email.split('@')[0], role);
  };
  add(ADMIN, 'admin'); add(TEACHER, 'instructor'); add(STUDENT, 'student');
  const log = db.prepare('INSERT INTO change_log (actor, action, subject, at) VALUES (?, ?, ?, ?)');
  log.run('act-a@example.com', 'Edited a course', 'ActivityCourse', '2026-03-01T10:00:00.000Z');
  log.run('act-b@example.com', 'Approved a payment', '=HYPERLINK("x")', '2026-03-05T10:00:00.000Z');
  log.run('act-b@example.com', 'Edited a course', '50%_off', '2026-03-09T10:00:00.000Z');
  db.prepare("INSERT INTO logins (email, name, status, timestamp, details) VALUES ('act-a@example.com', 'A', 'SUCCESS', '2026-03-02 09:00:00', 'ok')").run();
});

describe('activity record', () => {
  it.each([['no sign-in', undefined], ['a student', STUDENT], ['an instructor', TEACHER]])('refuses %s', async (_n, who) => {
    for (const url of ['/api/admin/activity', '/api/admin/activity.csv']) {
      expect((await get(url, who)).status).toBe(who ? 403 : 401);
    }
  });

  it('lists changes newest first and offers the filter choices', async () => {
    const body = (await get('/api/admin/activity?limit=2', ADMIN)).body;
    expect(body.rows.length).toBe(2);
    expect(body.rows[0].id).toBeGreaterThan(body.rows[1].id);
    expect(body.total).toBeGreaterThanOrEqual(3);
    expect(body.actions).toContain('Approved a payment');
    expect(body.actors).toContain('act-a@example.com');
  });

  it('filters by who, what, date and search text', async () => {
    const q = async (qs: string) => (await get(`/api/admin/activity?${qs}`, ADMIN)).body;
    expect((await q('actor=act-b@example.com')).total).toBe(2);
    expect((await q('actor=act-b@example.com&action=Edited%20a%20course')).rows.map((r: any) => r.subject)).toEqual(['50%_off']);
    expect((await q('from=2026-03-04&to=2026-03-06&actor=act-b@example.com')).total).toBe(1);
    expect((await q('q=ActivityCourse')).total).toBe(1);
    // % and _ in the search are plain characters, not wildcards
    expect((await q('q=50%25_off')).total).toBe(1);
    expect((await q('q=%25')).rows.every((r: any) => /%/.test(`${r.actor}${r.action}${r.subject}`))).toBe(true);
  });

  it('treats quotes in the search as text, not as SQL', async () => {
    const res = await get(`/api/admin/activity?q=${encodeURIComponent("' OR 1=1 --")}`, ADMIN);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(0);
  });

  it('shows sign-ins separately and caps the page size', async () => {
    const body = (await get('/api/admin/activity?kind=signins&actor=act-a@example.com', ADMIN)).body;
    expect(body.kind).toBe('signins');
    expect(body.rows.map((r: any) => r.action)).toEqual(['SUCCESS']);
    expect((await get('/api/admin/activity?limit=100000', ADMIN)).body.limit).toBe(200);
  });

  it('exports CSV with the same filters and defuses spreadsheet formulas', async () => {
    const res = await get('/api/admin/activity.csv?actor=act-b@example.com', ADMIN);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toContain('changes.csv');
    expect(res.text).toContain('"\'=HYPERLINK(""x"")"');
    expect(res.text).not.toContain('act-a@example.com');
    expect(res.text.split('\r\n').filter(Boolean).length).toBe(3);
  });

  it('does not change the record when read', async () => {
    const count = () => (db.prepare('SELECT COUNT(*) AS n FROM change_log').get() as any).n;
    const before = count();
    await get('/api/admin/activity', ADMIN);
    await get('/api/admin/activity.csv', ADMIN);
    expect(count()).toBe(before);
  });
});
