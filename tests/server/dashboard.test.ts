import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';

const as = (email: string) => ({ Authorization: `Bearer ${createToken({ email, name: 'x' })}` });
const ADMIN = 'admin@mountech.academy';
const TEACHER = 'dash-teacher@example.com';
const OTHER = 'dash-other-teacher@example.com';
const STUDENT = 'dash-student@example.com';
const OUTSIDER = 'dash-outsider@example.com';
const PENDING = 'dash-pending@example.com';

let course: string;
let otherCourse: string;

const get = (url: string, who?: string) => request(app).get(url).set(who ? as(who) : {});
const send = (method: 'put' | 'post' | 'delete', url: string, who: string | undefined, body?: object) =>
  request(app)[method](url).set(who ? as(who) : {}).send(body);
const renamedFirst = () => {
  const list = JSON.parse((db.prepare('SELECT syllabus FROM courses WHERE id = ?').get(course) as any).syllabus);
  return [{ ...list[0], title: 'Draft lesson' }, ...list.slice(1)];
};
const liveSyllabus = () => (db.prepare('SELECT syllabus_content FROM courses WHERE id = ?').get(course) as any).syllabus_content;

beforeAll(async () => {
  course = 'agentic-ai-multi-agent-systems';
  otherCourse = (db.prepare("SELECT id FROM courses WHERE id NOT LIKE 'agentic-%' LIMIT 1").get() as any).id;
  const add = (email: string, role: string) =>
    db.prepare("INSERT INTO users (email, name, passwordHash, passwordAlgorithm, role, isVerified) VALUES (?, ?, 'x', 'bcrypt', ?, 1)").run(email, email.split('@')[0], role);
  [[ADMIN, 'admin'], [TEACHER, 'instructor'], [OTHER, 'instructor'], [STUDENT, 'student'], [OUTSIDER, 'student'], [PENDING, 'student']].forEach(([e, r]) => {
    if (!db.prepare('SELECT 1 FROM users WHERE email = ?').get(e)) add(e, r);
  });
  for (const [email, id] of [[TEACHER, course], [OTHER, otherCourse]]) {
    const profile = db.prepare("INSERT INTO instructor_profiles (user_email, full_name, academic_title) VALUES (?, ?, 'Instructor')").run(email, email);
    db.prepare('INSERT INTO course_instructors (course_id, instructor_profile_id) VALUES (?, ?)').run(id, profile.lastInsertRowid);
  }
  const enrol = db.prepare("INSERT INTO enrollments (email, name, courseId, courseTitle, payment_status) VALUES (?, ?, ?, 'T', ?)");
  enrol.run(STUDENT, 'Dash Student', course, 'completed');
  enrol.run(PENDING, 'Dash Pending', course, 'pending');
  db.prepare('INSERT INTO live_sessions (course_id, title, start_time, end_time) VALUES (?, ?, ?, ?)').run(course, 'Past class', '2020-01-01T10:00:00Z', '2020-01-01T11:00:00Z');
  db.prepare('INSERT INTO live_sessions (course_id, title, start_time, end_time) VALUES (?, ?, ?, ?)').run(course, 'Next class', '2099-01-01T10:00:00Z', '2099-01-01T11:00:00Z');
});

describe('start page data', () => {
  it('needs a signed-in user', async () => {
    expect((await get('/api/dashboard')).status).toBe(401);
  });

  it('gives a student only their own learning', async () => {
    const body = (await get('/api/dashboard', STUDENT)).body;
    expect(body.overview).toBeUndefined();
    expect(body.teaching).toBeUndefined();
    expect(body.learning.courses.map((c: any) => c.id)).toEqual([course]);
    expect(body.learning.continueCourseId).toBe(course);
    expect(body.learning.nextSession.title).toBe('Next class');
  });

  it('lists an unpaid registration as pending, not as a course', async () => {
    const { learning } = (await get('/api/dashboard', PENDING)).body;
    expect(learning.courses).toEqual([]);
    expect(learning.pendingPayments.map((p: any) => p.courseId)).toEqual([course]);
    expect(learning.nextSession).toBeNull();
  });

  it('gives an instructor only the assigned course and its paid students', async () => {
    const body = (await get('/api/dashboard', TEACHER)).body;
    expect(body.overview).toBeUndefined();
    expect(body.teaching.map((c: any) => c.id)).toEqual([course]);
    expect(body.teaching[0].students.map((s: any) => s.email)).toEqual([STUDENT]);
  });

  it('shows an instructor the next class and the count of hidden materials, for their own course only', async () => {
    const before = (await get('/api/dashboard', TEACHER)).body.teaching[0].hiddenMaterials as number; // the course may already hold hidden draft links
    const lesson = db.prepare("INSERT INTO lessons (course_id, chapter, title, order_index) VALUES (?, 'C', 'L', 99)").run(course).lastInsertRowid;
    const add = db.prepare("INSERT INTO materials (lesson_id, kind, title, published, created_by, created_at) VALUES (?, 'link', ?, ?, 'x', 'now')");
    add.run(lesson, 'Hidden one', 0);
    add.run(lesson, 'Shown one', 1);
    const mine = (await get('/api/dashboard', TEACHER)).body.teaching[0];
    expect(mine.nextSession.title).toBe('Next class');
    expect(mine.hiddenMaterials).toBe(before + 1);
    const theirs = (await get('/api/dashboard', OTHER)).body.teaching[0];
    expect(theirs.hiddenMaterials).toBe(0);
    expect(theirs.nextSession).toBeNull();
    // learners never get these fields
    expect((await get('/api/dashboard', STUDENT)).body.teaching).toBeUndefined();
  });

  it('gives an admin the counts, without a copy of the change record', async () => {
    const { overview } = (await get('/api/dashboard', ADMIN)).body;
    expect(overview.users).toBeGreaterThanOrEqual(6);
    expect(overview.pendingPayments).toBe(1);
    expect(overview.changes).toBeUndefined();
  });
});

describe('lesson progress', () => {
  const url = () => `/api/courses/${course}/progress`;

  it('is closed to people outside the course', async () => {
    expect((await get(url())).status).toBe(401);
    expect((await get(url(), OUTSIDER)).status).toBe(403);
    expect((await send('put', url(), PENDING, { completed: [0] })).status).toBe(403);
  });

  it('is saved per person and shows on the start page and to the instructor', async () => {
    expect((await send('put', url(), STUDENT, { completed: [0, 0] })).body.completed).toEqual([0]);
    // Opening a course again must not erase what was done
    expect((await send('put', url(), STUDENT, {})).body.completed).toEqual([0]);
    expect((await get(url(), TEACHER)).body.completed).toEqual([]);
    expect((await get('/api/dashboard', STUDENT)).body.learning.courses[0].lessons[0].done).toBe(true);
    expect((await get('/api/dashboard', TEACHER)).body.teaching[0].students[0].lessonsDone).toBe(1);
  });

  it('rejects nonsense', async () => {
    expect((await send('put', url(), STUDENT, { completed: [-1] })).status).toBe(400);
  });
});

describe('course announcements', () => {
  const url = () => `/api/courses/${course}/announcements`;

  it('can be posted only by the course instructor or an admin', async () => {
    for (const who of [STUDENT, OTHER]) {
      expect((await send('post', url(), who, { body: 'hi' })).status).toBe(403);
    }
    expect((await send('post', url(), TEACHER, { body: '  ' })).status).toBe(400);
    expect((await send('post', url(), TEACHER, { body: 'Class moves to Friday' })).status).toBe(201);
  });

  it('are read by course members without revealing email addresses', async () => {
    const res = await get(url(), STUDENT);
    expect(res.body.announcements[0].body).toBe('Class moves to Friday');
    expect(JSON.stringify(res.body)).not.toContain('@');
    expect((await get(url(), OUTSIDER)).status).toBe(403);
  });

  it('cannot be removed through another course', async () => {
    const id = (await get(url(), TEACHER)).body.announcements[0].id;
    expect((await send('delete', `${url()}/${id}`, STUDENT)).status).toBe(403);
    expect((await send('delete', `/api/courses/${otherCourse}/announcements/${id}`, OTHER)).status).toBe(404);
    expect((await send('delete', `${url()}/${id}`, TEACHER)).status).toBe(200);
  });
});

describe('syllabus drafts', () => {
  const shared = () => `/api/courses/${course}/syllabus`;
  const portal = () => `/api/instructor/courses/${course}/syllabus`;
  const draftUrl = () => `/api/courses/${course}/draft`;

  it.each([['shared', shared], ['portal', portal]])('holds an instructor edit made through the %s route', async (_n, url) => {
    const before = liveSyllabus();
    const res = await send('put', url(), TEACHER, { syllabus_content: 'draft text', syllabus: renamedFirst() });
    expect(res.body.draft).toBe(true);
    expect(liveSyllabus()).toBe(before);
    expect(JSON.stringify((await get('/api/courses')).body)).not.toContain('Draft lesson');
  });

  it('is visible only to the people who manage the course', async () => {
    expect((await get(draftUrl(), STUDENT)).status).toBe(403);
    expect((await get(draftUrl(), OTHER)).status).toBe(403);
    expect((await get(draftUrl(), TEACHER)).body.draft.syllabus_content).toBe('draft text');
  });

  it('can be published only by an admin', async () => {
    expect((await send('post', `${draftUrl()}/publish`, TEACHER)).status).toBe(403);
    expect((await send('post', `${draftUrl()}/publish`, ADMIN)).status).toBe(200);
    expect(liveSyllabus()).toBe('draft text');
    expect((await get(draftUrl(), TEACHER)).body.draft).toBeNull();
    const log = (await get('/api/admin/activity?limit=200', ADMIN)).body.rows.map((c: any) => `${c.actor}:${c.action}`);
    expect(log).toContain(`${TEACHER}:Saved a syllabus draft`);
    expect(log).toContain(`${ADMIN}:Published a syllabus draft`);
  });

  it('will not overwrite a live edit made after it', async () => {
    const opened = (db.prepare('SELECT syllabus_last_updated_at AS at FROM courses WHERE id = ?').get(course) as any).at;
    expect((await send('put', shared(), TEACHER, { syllabus_content: 'older draft', clientLastUpdatedAt: opened })).body.draft).toBe(true);
    db.prepare("UPDATE courses SET syllabus_content = 'admin text', syllabus_last_updated_at = '2999-01-01T00:00:00Z' WHERE id = ?").run(course);
    expect((await get(draftUrl(), ADMIN)).body.draft.outdated).toBe(true);
    expect((await send('post', `${draftUrl()}/publish`, ADMIN)).status).toBe(409);
    expect(liveSyllabus()).toBe('admin text');
    expect((await send('delete', draftUrl(), TEACHER)).status).toBe(200);
  });

  it('is skipped for a course that is not published yet', async () => {
    db.prepare('UPDATE courses SET is_locked = 1, syllabus_last_updated_at = NULL WHERE id = ?').run(course);
    const res = await send('put', portal(), TEACHER, { syllabus_content: 'direct' });
    expect(res.body.draft).toBeUndefined();
    expect(liveSyllabus()).toBe('direct');
  });

  it('goes out of date when an admin edits the syllabus in the course form', async () => {
    db.prepare('UPDATE courses SET is_locked = 0, syllabus_last_updated_at = NULL WHERE id = ?').run(course);
    await send('put', portal(), TEACHER, { syllabus_content: 'waiting' });
    await new Promise((r) => setTimeout(r, 5));
    const c = (await get('/api/admin/courses', ADMIN)).body.courses.find((x: any) => x.id === course);
    const res = await send('put', `/api/admin/courses/${course}`, ADMIN, {
      ...c, partnerName: c.partnerName || '', price: c.price || 0, instructor_profile_id: undefined, instructors: undefined, instructor_profile_ids: undefined,
      syllabus: [{ chapter: 'Lesson 1', title: 'Admin lesson', description: 'a' }],
    });
    expect(res.status).toBe(200);
    expect((await send('post', `${draftUrl()}/publish`, ADMIN)).status).toBe(409);
    await send('delete', draftUrl(), ADMIN);
  });
});

describe('change record', () => {
  it('does not record refused changes', async () => {
    const before = (db.prepare('SELECT COUNT(*) AS n FROM change_log').get() as any).n;
    await send('post', '/api/admin/users', STUDENT, { email: 'nope@example.com' });
    await send('post', `/api/courses/${course}/announcements`, ADMIN, { body: '' });
    expect((db.prepare('SELECT COUNT(*) AS n FROM change_log').get() as any).n).toBe(before);
  });
});
