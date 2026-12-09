import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { setupLearningSchema } from '../../server/db/learningSchema';
import { createToken } from '../../server/middlewares/auth';

const people = {
  admin: 'admin@mountech.academy',
  teacher: 'teach@att.test',
  other: 'otherteach@att.test',
  asha: 'asha@att.test', // January
  binod: 'binod@att.test', // January; name is a spreadsheet formula
  chandra: 'chandra@att.test', // February
  outsider: 'outsider@att.test',
};
type Who = keyof typeof people;
const names: Record<string, string> = { asha: 'Asha Rai', binod: '=HYPERLINK("x")', chandra: 'Chandra Thapa' };
const as = (who: Who) => ({ Authorization: `Bearer ${createToken({ email: people[who], name: who })}` });
const get = (who: Who, url: string) => request(app).get(url).set(as(who));
const put = (who: Who, url: string, body: object = {}) => request(app).put(url).set(as(who)).send(body);

const C = '/api/courses/att-a';
const at = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
let january = 0;
let february = 0;
let started = 0; // class that began an hour ago
let soon = 0; // class that opens for joining in 2 minutes

const addClass = (title: string, startMin: number, cohortId: number | null) =>
  Number(db.prepare('INSERT INTO live_sessions (course_id, title, start_time, end_time, cohort_id) VALUES (?, ?, ?, ?, ?)')
    .run('att-a', title, at(startMin), at(startMin + 90), cohortId).lastInsertRowid);

beforeAll(() => {
  setupLearningSchema(db);
  const addUser = db.prepare("INSERT OR IGNORE INTO users (email, name, passwordHash, role, isVerified, createdAt) VALUES (?, ?, 'x', ?, 1, datetime('now'))");
  for (const [who, email] of Object.entries(people)) {
    addUser.run(email, names[who] || who, who === 'teacher' || who === 'other' ? 'instructor' : who === 'admin' ? 'admin' : 'student');
  }
  const columns = (db.prepare('PRAGMA table_info(courses)').all() as any[]).map((c) => c.name);
  const template = db.prepare('SELECT * FROM courses LIMIT 1').get() as any;
  const row = { ...template, id: 'att-a', title: 'Attendance course', syllabus: '[]', is_locked: 0, delivery: 'cohort' };
  db.prepare(`INSERT INTO courses (${columns.join(',')}) VALUES (${columns.map(() => '?').join(',')})`).run(...columns.map((c) => (row as any)[c]));

  const profile = db.prepare("INSERT INTO instructor_profiles (user_email, full_name, academic_title, short_bio) VALUES (?, ?, 'T', 'T')");
  const teacherProfile = profile.run(people.teacher, 'Tara Teacher').lastInsertRowid;
  profile.run(people.other, 'Om Other');
  db.prepare('INSERT INTO course_instructors (course_id, instructor_profile_id, display_order) VALUES (?, ?, 1)').run('att-a', teacherProfile);

  const cohort = db.prepare("INSERT INTO cohorts (course_id, name, start_date, end_date, seats, created_at) VALUES ('att-a', ?, '2026-01-01', '2027-12-31', 10, datetime('now'))");
  january = Number(cohort.run('January').lastInsertRowid);
  february = Number(cohort.run('February').lastInsertRowid);
  const enrol = db.prepare("INSERT INTO enrollments (email, name, courseId, courseTitle, status, timestamp, cohort_id) VALUES (?, ?, 'att-a', 'Attendance course', 'Enrolled', datetime('now'), ?)");
  enrol.run(people.asha, names.asha, january);
  enrol.run(people.binod, names.binod, january);
  enrol.run(people.chandra, names.chandra, february);

  started = addClass('Started class', -60, january);
  soon = addClass('Soon class', 2, january);
  addClass('Later class', 2000, january);
  addClass('February class', -60, february);
});

describe('opening the class link', () => {
  it('is noted once for a learner, at the first time, and not for staff or refused people', async () => {
    expect((await get('chandra', `/api/sessions/${soon}/join`)).status).toBe(403); // other cohort
    expect((await get('outsider', `/api/sessions/${soon}/join`)).status).toBe(403);
    expect((await get('teacher', `/api/sessions/${soon}/join`)).status).toBe(200);
    expect(db.prepare('SELECT COUNT(*) AS n FROM class_joins WHERE session_id = ?').get(soon)).toMatchObject({ n: 0 });

    expect((await get('asha', `/api/sessions/${soon}/join`)).status).toBe(200);
    const first = (db.prepare('SELECT first_joined_at FROM class_joins WHERE session_id = ? AND email = ?').get(soon, people.asha) as any).first_joined_at;
    await new Promise((r) => setTimeout(r, 15));
    expect((await get('asha', `/api/sessions/${soon}/join`)).status).toBe(200);
    expect(db.prepare('SELECT first_joined_at FROM class_joins WHERE session_id = ?').all(soon)).toEqual([{ first_joined_at: first }]);
  });

  it('is shown to the course staff next to each learner', async () => {
    db.prepare('INSERT OR IGNORE INTO class_joins (session_id, email, first_joined_at) VALUES (?, ?, ?)').run(started, people.asha, at(-55));
    const res = await get('teacher', `${C}/sessions/${started}/attendance`);
    expect(res.status).toBe(200);
    const asha = res.body.learners.find((l: any) => l.email === people.asha);
    const binod = res.body.learners.find((l: any) => l.email === people.binod);
    expect(asha.joinedAt).toBeTruthy();
    expect(binod.joinedAt).toBeNull();
    expect(asha.present).toBeNull(); // opening the link does not mark anyone present
    expect(res.body.learners.map((l: any) => l.email)).not.toContain(people.chandra);
  });
});

describe('marking attendance', () => {
  const url = () => `${C}/sessions/${started}/attendance`;

  it('is for the course staff only', async () => {
    for (const who of ['other', 'asha', 'outsider'] as const) {
      expect((await get(who, url())).status, who).toBe(403);
      expect((await put(who, url(), { marks: [{ email: people.asha, present: true }] })).status, who).toBe(403);
    }
  });

  it('keeps every change, with who made it, and never removes a mark', async () => {
    const mark = (present: boolean, who: Who = 'teacher') => put(who, url(), { marks: [{ email: people.asha, present }, { email: people.binod, present: false }] });
    expect((await mark(true)).status).toBe(200);
    expect((await mark(true)).status).toBe(200); // nothing changed, nothing logged
    expect((await mark(false, 'admin')).status).toBe(200);
    expect((await mark(true)).status).toBe(200);
    const log = db.prepare('SELECT present, marked_by FROM attendance_log WHERE session_id = ? AND email = ? ORDER BY id').all(started, people.asha);
    expect(log).toEqual([
      { present: 1, marked_by: people.teacher },
      { present: 0, marked_by: people.admin },
      { present: 1, marked_by: people.teacher },
    ]);
    const shown = (await get('teacher', url())).body.learners.find((l: any) => l.email === people.asha);
    expect(shown).toMatchObject({ present: true, markedBy: 'teacher' });
    expect(db.prepare('SELECT COUNT(*) AS n FROM attendance WHERE session_id = ?').get(started)).toMatchObject({ n: 2 });
  });

  it('cannot include someone from another cohort or be marked before the class starts', async () => {
    expect((await put('teacher', url(), { marks: [{ email: people.chandra, present: true }] })).status).toBe(400);
    expect((await put('teacher', `${C}/sessions/${soon + 1}/attendance`, { marks: [{ email: people.asha, present: true }] })).status).toBe(409);
  });
});

describe('what a learner sees', () => {
  it('is their own record and the share needed, nobody else', async () => {
    const res = await get('asha', `${C}/classroom`);
    expect(res.body.attendance).toMatchObject({ classes: 3, present: 1, required: 80, needed: 3 });
    const text = JSON.stringify(res.body);
    expect(text).not.toContain(people.binod);
    expect(text).not.toContain('first_joined_at');
    const mine = res.body.classes.find((c: any) => c.id === started);
    expect(mine.present).toBe(true);
    expect((await get('binod', `${C}/classroom`)).body.classes.find((c: any) => c.id === started).present).toBe(false);
    expect((await get('outsider', `${C}/classroom`)).status).toBe(403);
  });
});

describe('attendance export', () => {
  const csv = (who: Who, query = '') => get(who, `${C}/attendance.csv${query}`);

  it('is for the course staff only', async () => {
    for (const who of ['other', 'asha', 'outsider'] as const) expect((await csv(who)).status, who).toBe(403);
    expect((await request(app).get(`${C}/attendance.csv`)).status).toBe(401);
  });

  it('has one row per learner and class, for the course or one cohort, with formulas defused', async () => {
    const all = await csv('teacher');
    expect(all.status).toBe(200);
    expect(all.headers['content-type']).toContain('text/csv');
    expect(all.headers['cache-control']).toBe('no-store');
    const lines = all.text.trim().split('\r\n');
    expect(lines).toHaveLength(1 + 2 * 3 + 1); // January: 2 learners x 3 classes, February: 1 learner x 1 class
    expect(all.text).toContain(`"'=HYPERLINK(""x"")"`);
    expect(all.text).toContain('"present"');
    const feb = await csv('admin', `?cohort=${february}`);
    expect(feb.text.trim().split('\r\n')).toHaveLength(2);
    expect(feb.text).not.toContain(people.asha);
    expect((await csv('teacher', '?cohort=999999')).status).toBe(400);
  });
});
