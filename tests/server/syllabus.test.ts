import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';

const as = (email: string) => ({ Authorization: `Bearer ${createToken({ email, name: 'x' })}` });
const ADMIN = 'admin@mountech.academy';
const TEACHER = 'syl-teacher@example.com';
const OTHER = 'syl-other@example.com';
const STUDENT = 'syl-student@example.com';

const L = (title: string) => ({ chapter: 'Chapter', title, description: '' });
const ABC = [L('A'), L('B'), L('C')];
const free = 'syl-free';
const busy = 'syl-busy';

const get = (url: string, who?: string) => request(app).get(url).set(who ? as(who) : {});
const put = (course: string, who: string, body: object, path = 'courses') => request(app).put(`/api/${path === 'courses' ? 'courses' : 'instructor/courses'}/${course}/syllabus`).set(as(who)).send(body);
const live = (course: string) => JSON.parse((db.prepare('SELECT syllabus FROM courses WHERE id = ?').get(course) as any).syllabus).map((l: any) => l.title);

beforeAll(() => {
  const user = (email: string, role: string) => {
    if (!db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
      db.prepare("INSERT INTO users (email, name, passwordHash, passwordAlgorithm, role, isVerified) VALUES (?, ?, 'x', 'bcrypt', ?, 1)").run(email, email.split('@')[0], role);
    }
  };
  [[ADMIN, 'admin'], [TEACHER, 'instructor'], [OTHER, 'instructor'], [STUDENT, 'student']].forEach(([e, r]) => user(e, r));
  for (const id of [free, busy]) {
    db.prepare(`INSERT INTO courses (id, title, type, difficulty, topic, description, fullDescription, instructorName, instructorTitle, duration, lessonCount,
      skillsAcquired, requirements, syllabus, thumbnailBg, thumbnailIconCode) VALUES (?, ?, 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', '3', '[]', '[]', ?, 'x', 'x')`)
      .run(id, id, JSON.stringify(ABC));
    ABC.forEach((l, i) => db.prepare('INSERT INTO lessons (course_id, chapter, title, description, order_index) VALUES (?, ?, ?, ?, ?)').run(id, l.chapter, l.title, '', i + 1));
    const profile = (db.prepare('SELECT id FROM instructor_profiles WHERE user_email = ?').get(TEACHER) as any)?.id
      ?? db.prepare("INSERT INTO instructor_profiles (user_email, full_name, academic_title) VALUES (?, ?, 'Instructor')").run(TEACHER, TEACHER).lastInsertRowid;
    db.prepare('INSERT INTO course_instructors (course_id, instructor_profile_id) VALUES (?, ?)').run(id, profile);
  }
  const lesson = db.prepare('SELECT id FROM lessons WHERE course_id = ? AND order_index = 1').get(busy) as any;
  db.prepare("INSERT INTO lesson_notes (lesson_id, body, published, updated_by, updated_at) VALUES (?, 'note', 0, 'x', '2020-01-01')").run(lesson.id);
});

describe('moving lessons', () => {
  it('lets an admin reorder lessons that have nothing attached', async () => {
    const res = await put(free, ADMIN, { syllabus: [L('C'), L('A'), L('B')], syllabus_content: '', clientLastUpdatedAt: new Date().toISOString() });
    expect(res.status).toBe(200);
    expect(live(free)).toEqual(['C', 'A', 'B']);
    expect((db.prepare('SELECT title FROM lessons WHERE course_id = ? ORDER BY order_index').all(free) as any[]).map((l) => l.title)).toEqual(['C', 'A', 'B']);
  });

  it('refuses to reorder or remove lessons that have notes, materials or progress', async () => {
    for (const next of [[L('B'), L('A'), L('C')], [L('A'), L('B')]]) {
      const res = await put(busy, ADMIN, { syllabus: next, clientLastUpdatedAt: new Date().toISOString() });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('LESSONS_IN_USE');
    }
    expect(live(busy)).toEqual(['A', 'B', 'C']);
  });

  it('refuses the same change through the instructor route and when publishing a draft', async () => {
    expect((await put(busy, TEACHER, { syllabus: [L('B'), L('A'), L('C')] }, 'instructor')).status).toBe(409);
    db.prepare("INSERT INTO course_drafts (course_id, syllabus, syllabus_content, updated_by, updated_at) VALUES (?, ?, '', ?, '2999-01-01T00:00:00Z')")
      .run(busy, JSON.stringify([L('C'), L('B'), L('A')]), TEACHER);
    const res = await request(app).post(`/api/courses/${busy}/draft/publish`).set(as(ADMIN));
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('LESSONS_IN_USE');
    expect(live(busy)).toEqual(['A', 'B', 'C']);
    db.prepare('DELETE FROM course_drafts WHERE course_id = ?').run(busy);
  });

  it('still allows a rename and a new lesson at the end', async () => {
    const res = await put(busy, ADMIN, { syllabus: [L('A one'), L('B'), L('C'), L('D')], clientLastUpdatedAt: new Date().toISOString() });
    expect(res.status).toBe(200);
    expect(live(busy)).toEqual(['A one', 'B', 'C', 'D']);
  });
});

describe('syllabus history', () => {
  it('keeps the earlier versions and says what is attached', async () => {
    const res = await get(`/api/courses/${busy}/syllabus/history`, TEACHER);
    expect(res.status).toBe(200);
    expect(res.body.inUse).toContain('Lessons have notes');
    expect(res.body.lastSaved.at).toBeTruthy();
    expect(res.body.revisions.length).toBeGreaterThanOrEqual(2);
    expect(res.body.revisions.at(-1).kind).toBe('earlier');
    expect(res.body.revisions.at(-1).savedAt).toBeNull();
    expect(res.body.revisions.at(-1).savedByName).toBeNull();
    const first = await get(`/api/courses/${busy}/syllabus/history/${res.body.revisions.at(-1).id}`, TEACHER);
    expect(first.body.revision.syllabus.map((l: any) => l.title)).toEqual(['A', 'B', 'C']);
  });

  it('is only for people who manage that course', async () => {
    expect((await get(`/api/courses/${busy}/syllabus/history`)).status).toBe(401);
    expect((await get(`/api/courses/${busy}/syllabus/history`, STUDENT)).status).toBe(403);
    expect((await get(`/api/courses/${busy}/syllabus/history`, OTHER)).status).toBe(403);
    const id = (await get(`/api/courses/${busy}/syllabus/history`, ADMIN)).body.revisions[0].id;
    expect((await get(`/api/courses/${free}/syllabus/history/${id}`, ADMIN)).status).toBe(404);
  });

  it('records an instructor draft without changing the live course', async () => {
    const before = live(free);
    const res = await put(free, TEACHER, { syllabus: [L('C'), L('A'), L('B'), L('E')], clientLastUpdatedAt: new Date().toISOString() });
    expect(res.body.draft).toBe(true);
    expect(live(free)).toEqual(before);
    const kinds = (await get(`/api/courses/${free}/syllabus/history`, TEACHER)).body.revisions.map((r: any) => r.kind);
    expect(kinds[0]).toBe('draft');
  });
});
