import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';

const as = (email: string) => ({ Authorization: `Bearer ${createToken({ email, name: 'x' })}` });
const ADMIN = 'admin@mountech.academy';
const TEACHER = 'ca-teacher@example.com';
const STUDENT = 'ca-student@example.com';
const PENDING = 'ca-pending@example.com';
const get = (url: string, who?: string) => request(app).get(url).set(who ? as(who) : {});
const URLS = ['/api/admin/course-overview', '/api/admin/courses.csv', '/api/admin/users.csv', '/api/admin/enrolments.csv'];
let course: string;

beforeAll(() => {
  course = (db.prepare('SELECT id FROM courses LIMIT 1').get() as any).id;
  const add = (email: string, name: string, role: string) => {
    if (!db.prepare('SELECT 1 FROM users WHERE email = ?').get(email))
      db.prepare("INSERT INTO users (email, name, passwordHash, passwordAlgorithm, role, isVerified) VALUES (?, ?, 'x', 'bcrypt', ?, 1)").run(email, name, role);
  };
  add(ADMIN, 'Admin', 'admin'); add(TEACHER, 'Teach', 'instructor'); add(STUDENT, '=cmd|calc', 'student'); add(PENDING, 'Pend', 'student');
  const enrol = db.prepare("INSERT INTO enrollments (email, name, courseId, courseTitle, payment_status, payment_reference) VALUES (?, ?, ?, 'T', ?, ?)");
  enrol.run(STUDENT, '=cmd|calc', course, 'completed', 'REF-SECRET-1');
  enrol.run(PENDING, 'Pend', course, 'pending', 'REF-SECRET-2');
  db.prepare('INSERT INTO live_sessions (course_id, title, start_time, end_time) VALUES (?, ?, ?, ?)').run(course, 'Far class', '2099-01-01T10:00:00Z', '2099-01-01T11:00:00Z');
});

describe('course management data', () => {
  it.each([['no sign-in', undefined, 401], ['a student', STUDENT, 403], ['an instructor', TEACHER, 403]])('refuses %s', async (_n, who, status) => {
    for (const url of URLS) expect((await get(url, who)).status).toBe(status);
  });

  it('gives an admin each course with learners, pending payments and the next class', async () => {
    const body = (await get('/api/admin/course-overview', ADMIN)).body;
    const mine = body.courses.find((c: any) => c.id === course);
    expect(body.courses.length).toBe((db.prepare('SELECT COUNT(*) AS n FROM courses').get() as any).n);
    expect(mine.pending).toBeGreaterThanOrEqual(1);
    expect(mine.learners).toBeGreaterThanOrEqual(1);
    expect(mine.nextClass).toBe('2099-01-01T10:00:00Z');
    expect(typeof mine.locked).toBe('boolean');
  });

  it('exports courses, people and enrolments as CSV', async () => {
    for (const [url, file] of [['courses.csv', 'courses.csv'], ['users.csv', 'users.csv'], ['enrolments.csv', 'enrolments.csv']]) {
      const res = await get(`/api/admin/${url}`, ADMIN);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/csv/);
      expect(res.headers['content-disposition']).toContain(file);
    }
    expect((await get('/api/admin/courses.csv', ADMIN)).text.split('\r\n').length).toBeGreaterThan(2);
  });

  it('keeps formulas inert and leaves payment references out of the enrolment CSV', async () => {
    const people = (await get('/api/admin/users.csv', ADMIN)).text;
    expect(people).toContain(`"'=cmd|calc"`);
    const enrolments = (await get('/api/admin/enrolments.csv', ADMIN)).text;
    expect(enrolments).toContain(`"'=cmd|calc"`);
    expect(enrolments).not.toContain('REF-SECRET');
    expect(enrolments).toContain('"pending"');
  });

  it('reading changes nothing', async () => {
    const counts = () => ['courses', 'users', 'enrollments', 'change_log'].map((t) => (db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as any).n);
    const before = counts();
    for (const url of URLS) await get(url, ADMIN);
    expect(counts()).toEqual(before);
  });
});
