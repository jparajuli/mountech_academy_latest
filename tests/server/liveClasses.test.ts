import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import request from 'supertest';

const outbox: any[] = [];
vi.mock('nodemailer', () => ({
  default: { createTransport: () => ({ sendMail: async (message: any) => { outbox.push(message); } }) },
}));

import app from '../../server/app';
import db from '../../server/db/database';
import { setupLearningSchema } from '../../server/db/learningSchema';
import { createToken } from '../../server/middlewares/auth';
import { calendarFile, providerOf } from '../../server/utils/meetings';

const people = {
  admin: 'admin@mountech.academy',
  teacher: 'teach@live.test',
  other: 'otherteach@live.test',
  asha: 'asha@live.test', // learner, January cohort
  binod: 'binod@live.test', // learner, February cohort
  pending: 'pending@live.test', // has not paid yet
  outsider: 'outsider@live.test',
};
type Who = keyof typeof people;
const as = (who: Who) => ({ Authorization: `Bearer ${createToken({ email: people[who], name: who })}` });
const get = (who: Who, url: string) => request(app).get(url).set(as(who));
const put = (who: Who, url: string, body: object = {}) => request(app).put(url).set(as(who)).send(body);
const post = (who: Who, url: string, body: object = {}) => request(app).post(url).set(as(who)).send(body);

const C = '/api/courses/live-a';
const MEET = 'https://meet.google.com/abc-defg-hij';
const at = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
let january = 0;
let february = 0;

const addClass = async (startMin: number, extra: object = {}, cohortId = january) => {
  const res = await post('admin', '/api/admin/courses/live-a/sessions', { title: 'Class', start_time: at(startMin), end_time: at(startMin + 60), cohortId, ...extra });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return Number(res.body.session.id);
};

beforeAll(() => {
  Object.assign(process.env, {
    SMTP_HOST: 'smtp.test', SMTP_PORT: '587', SMTP_USER: 'u', SMTP_PASS: 'p',
    SMTP_FROM_EMAIL: 'academy@example.org', APP_URL: 'https://academy.example.org', CRON_SECRET: 'cron-secret-value',
  });
  setupLearningSchema(db);
  const addUser = db.prepare("INSERT OR IGNORE INTO users (email, name, passwordHash, role, isVerified, createdAt) VALUES (?, ?, 'x', ?, 1, datetime('now'))");
  for (const [who, email] of Object.entries(people)) {
    addUser.run(email, who, who === 'teacher' || who === 'other' ? 'instructor' : who === 'admin' ? 'admin' : 'student');
  }
  const columns = (db.prepare('PRAGMA table_info(courses)').all() as any[]).map((c) => c.name);
  const template = db.prepare('SELECT * FROM courses LIMIT 1').get() as any;
  const row = { ...template, id: 'live-a', title: 'Live course A', syllabus: '[]', is_locked: 0, delivery: 'cohort' };
  db.prepare(`INSERT INTO courses (${columns.join(',')}) VALUES (${columns.map(() => '?').join(',')})`).run(...columns.map((c) => (row as any)[c]));

  const profile = db.prepare("INSERT INTO instructor_profiles (user_email, full_name, academic_title, short_bio) VALUES (?, ?, 'T', 'T')");
  const teacherProfile = profile.run(people.teacher, 'Tara Teacher').lastInsertRowid;
  profile.run(people.other, 'Om Other');
  db.prepare('INSERT INTO course_instructors (course_id, instructor_profile_id, display_order) VALUES (?, ?, 1)').run('live-a', teacherProfile);

  const cohort = db.prepare("INSERT INTO cohorts (course_id, name, start_date, end_date, seats, created_at) VALUES ('live-a', ?, '2026-01-01', '2027-12-31', 10, datetime('now'))");
  january = Number(cohort.run('January').lastInsertRowid);
  february = Number(cohort.run('February').lastInsertRowid);
  const enrol = db.prepare("INSERT INTO enrollments (email, name, courseId, courseTitle, status, timestamp, cohort_id, payment_status) VALUES (?, ?, 'live-a', 'Live course A', 'Enrolled', datetime('now'), ?, ?)");
  enrol.run(people.asha, 'Asha Rai', january, null);
  enrol.run(people.binod, 'Binod', february, null);
  enrol.run(people.pending, 'Pat Pending', january, 'pending');
});
beforeEach(() => { outbox.length = 0; });

describe('meeting links', () => {
  it('are recognised only for known tools, over https', () => {
    expect(providerOf(MEET)).toBe('google_meet');
    expect(providerOf('https://us02web.zoom.us/j/123')).toBe('zoom');
    expect(providerOf('https://teams.microsoft.com/l/meetup-join/x')).toBe('teams');
    expect(providerOf('https://meet.jit.si/Room')).toBe('jitsi');
    for (const bad of ['http://meet.google.com/x', 'https://evil.example/meet.google.com', 'https://meet.google.com.evil.example/x', 'javascript:alert(1)', 'not a link']) {
      expect(providerOf(bad), bad).toBeNull();
    }
  });

  it('are saved when a class is scheduled, and refused when unknown', async () => {
    const bad = await post('admin', '/api/admin/courses/live-a/sessions', { title: 'X', start_time: at(60), end_time: at(120), cohortId: january, meeting_url: 'https://evil.example/room' });
    expect(bad.status).toBe(400);
    const id = await addClass(600, { meeting_url: MEET, notes: 'Passcode 1234' });
    expect(db.prepare('SELECT meeting_url, meeting_provider FROM live_sessions WHERE id = ?').get(id)).toMatchObject({ meeting_url: MEET, meeting_provider: 'google_meet' });
  });
});

describe('joining a class', () => {
  it('sends the saved link, with the note, inside the 5 minute window', async () => {
    const id = await addClass(2, { meeting_url: MEET, notes: 'Passcode 1234' });
    const res = await get('asha', `/api/sessions/${id}/join`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ meetUrl: MEET, provider: 'Google Meet', notes: 'Passcode 1234' });
    expect((await get('teacher', `/api/sessions/${id}/join`)).body.meetUrl).toBe(MEET);
  });

  it('is locked until 5 minutes before the start', async () => {
    const id = await addClass(30, { meeting_url: MEET });
    const res = await get('asha', `/api/sessions/${id}/join`);
    expect(res.status).toBe(403);
    expect(JSON.stringify(res.body)).not.toContain('meet.google.com');
  });

  it('is refused to other cohorts, people who have not paid and outsiders', async () => {
    const id = await addClass(2, { meeting_url: MEET });
    for (const who of ['binod', 'pending', 'outsider'] as const) {
      const res = await get(who, `/api/sessions/${id}/join`);
      expect(res.status, who).toBe(403);
      expect(JSON.stringify(res.body), who).not.toContain('meet.google.com');
    }
    expect((await request(app).get(`/api/sessions/${id}/join`)).status).toBe(401);
  });

  it('uses a random room that does not change when no link was saved', async () => {
    const id = await addClass(2);
    const first = (await get('asha', `/api/sessions/${id}/join`)).body.meetUrl as string;
    const second = (await get('teacher', `/api/sessions/${id}/join`)).body.meetUrl as string;
    expect(first).toBe(second);
    expect(first).toMatch(/^https:\/\/meet\.jit\.si\/MountechAcademy-[0-9a-f]{32}$/);
    const other = await addClass(2);
    expect((await get('asha', `/api/sessions/${other}/join`)).body.meetUrl).not.toBe(first);
  });

  it('never appears in the class lists, the classroom or the public catalogue', async () => {
    const id = await addClass(600, { meeting_url: MEET, notes: 'Passcode 1234' });
    const seen = [
      (await get('asha', `${C}/sessions`)).text,
      (await get('asha', `${C}/classroom`)).text,
      (await get('binod', `${C}/classroom`)).text,
      (await request(app).get('/api/public/courses')).text,
      (await request(app).get('/api/courses')).text,
    ].join('');
    expect(seen).not.toContain('meet.google.com');
    expect(seen).not.toContain('Passcode');
    const manage = (await get('teacher', `${C}/manage`)).body.classes.find((c: any) => c.id === id);
    expect(manage).toMatchObject({ meetingUrl: MEET, provider: 'Google Meet', notes: 'Passcode 1234' });
    expect((await get('asha', `${C}/manage`)).status).toBe(403);
  });
});

describe('editing a class', () => {
  it('is done by the course staff: link, note and recording', async () => {
    const id = await addClass(-300, {});
    const url = `${C}/sessions/${id}`;
    const body = { meeting_url: 'https://zoom.us/j/999', notes: 'Bring questions', recording_url: 'https://example.org/recording' };
    for (const who of ['other', 'asha', 'outsider'] as const) expect((await put(who, url, body)).status, who).toBe(403);
    expect((await request(app).put(url).send(body)).status).toBe(401);
    expect((await put('teacher', url, { ...body, meeting_url: 'https://evil.example/x' })).status).toBe(400);
    expect((await put('teacher', url, { ...body, recording_url: 'http://example.org/r' })).status).toBe(400);
    expect((await put('teacher', `/api/courses/other-course/sessions/${id}`, body)).status).toBe(403);
    expect((await put('teacher', url, body)).status).toBe(200);
    expect(db.prepare('SELECT meeting_provider, recording_url FROM live_sessions WHERE id = ?').get(id)).toMatchObject({ meeting_provider: 'zoom', recording_url: 'https://example.org/recording' });
    expect((await put('admin', url, { meeting_url: '', notes: '', recording_url: '' })).status).toBe(200);
    expect(db.prepare('SELECT meeting_url FROM live_sessions WHERE id = ?').get(id)).toMatchObject({ meeting_url: null });
  });

  it('shows the recording to learners of that class only', async () => {
    const id = await addClass(-400, {});
    await put('teacher', `${C}/sessions/${id}`, { recording_url: 'https://example.org/rec-1' });
    const mine = (await get('asha', `${C}/classroom`)).body.classes.find((c: any) => c.id === id);
    expect(mine.recordingUrl).toBe('https://example.org/rec-1');
    expect((await get('binod', `${C}/classroom`)).body.classes.find((c: any) => c.id === id)).toBeUndefined();
    expect((await get('outsider', `${C}/classroom`)).status).toBe(403);
  });

  it('is recorded in the change log', () => {
    expect(db.prepare("SELECT COUNT(*) AS n FROM change_log WHERE action = 'Edited a class'").get()).toMatchObject({ n: expect.any(Number) });
  });
});

describe('calendar files', () => {
  it('go to people in the class, and link to the course page, not the meeting', async () => {
    const id = await addClass(600, { meeting_url: MEET });
    const res = await get('asha', `/api/sessions/${id}/calendar.ics`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/calendar');
    expect(res.text).toMatch(/^BEGIN:VCALENDAR\r\n/);
    expect(res.text).toMatch(/DTSTART:\d{8}T\d{6}Z/);
    expect(res.text).toContain('Live course A');
    expect(res.text).toContain('https://academy.example.org/courses/live-a/learn');
    expect(res.text).not.toContain('meet.google.com');
    for (const who of ['binod', 'pending', 'outsider'] as const) expect((await get(who, `/api/sessions/${id}/calendar.ics`)).status, who).toBe(403);
    expect((await request(app).get(`/api/sessions/${id}/calendar.ics`)).status).toBe(401);
  });

  it('keep lines short and escape text', () => {
    const file = calendarFile({ id: 1, course_id: 'c', title: 'A, B; C\nD ' + 'x'.repeat(200), start_time: at(10), end_time: at(70) }, 'T');
    expect(file).toContain('A\\, B\; C\\nD');
    expect(file.split('\r\n').every((line) => Buffer.byteLength(line) <= 75)).toBe(true);
  });
});

describe('class reminders', () => {
  const run = (header?: string) => request(app).post('/api/cron/reminders').set(header ? { Authorization: header } : {});

  it('are run only with the secret', async () => {
    expect((await run()).status).toBe(401);
    expect((await run('Bearer wrong')).status).toBe(401);
    expect((await request(app).get('/api/cron/reminders').set('Authorization', 'Bearer cron-secret-value-x')).status).toBe(401);
    expect(outbox).toHaveLength(0);
  });

  it('go once to the cohort that is approved, with the course page and no meeting link', async () => {
    db.prepare('UPDATE live_sessions SET reminder_sent = 1').run(); // classes made by the tests above
    const soon = await addClass(10, { meeting_url: MEET }, january);
    const later = await addClass(300, { meeting_url: MEET }, january);
    const res = await run('Bearer cron-secret-value');
    expect(res.status).toBe(200);
    expect(res.body.emails).toBe(1);
    expect(outbox.map((m) => m.to)).toEqual([people.asha]);
    expect(outbox[0].html).toContain('https://academy.example.org/courses/live-a/learn');
    expect(outbox[0].html).not.toContain('meet.google.com');
    expect(db.prepare('SELECT reminder_sent FROM live_sessions WHERE id = ?').get(soon)).toMatchObject({ reminder_sent: 1 });
    expect(db.prepare('SELECT reminder_sent FROM live_sessions WHERE id = ?').get(later)).toMatchObject({ reminder_sent: 0 });
    outbox.length = 0;
    expect((await run('Bearer cron-secret-value')).body).toMatchObject({ classes: 0, emails: 0 });
    expect(outbox).toHaveLength(0);
  });
});
