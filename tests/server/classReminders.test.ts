import { describe, it, expect, beforeAll, vi } from 'vitest';
import request from 'supertest';

const sent: string[] = [];
vi.mock('../../server/utils/email', async (orig) => ({
  ...(await orig<typeof import('../../server/utils/email')>()),
  sendLiveClassReminderEmail: vi.fn(async (email: string, _n: string, title: string) => { sent.push(`${email}|${title}`); }),
}));

import app from '../../server/app';
import db from '../../server/db/database';
import { processReminderEmails, REMINDER_WINDOW_MS, cronAllowed } from '../../server/utils/reminderScheduler';

const NOW = Date.parse('2026-12-21T10:00:00Z');
const at = (min: number) => new Date(NOW + min * 60000).toISOString();
const COURSE = 'ai-python-for-beginners';

function session(title: string, startMin: number, cohort: number | null = null) {
  return db.prepare("INSERT INTO live_sessions (course_id, title, start_time, end_time, cohort_id, reminder_sent) VALUES (?, ?, ?, ?, ?, 0)")
    .run(COURSE, title, at(startMin), at(startMin + 60), cohort).lastInsertRowid;
}
function enrol(email: string, payment: string | null = null) {
  db.prepare("INSERT OR IGNORE INTO users (email, name, passwordHash, role, isVerified, createdAt) VALUES (?, ?, 'x', 'student', 1, datetime('now'))").run(email, email.split('@')[0]);
  db.prepare("INSERT INTO enrollments (email, name, courseId, courseTitle, status, timestamp, payment_status) VALUES (?, ?, ?, 'Course', 'Enrolled', datetime('now'), ?)").run(email, email.split('@')[0], COURSE, payment);
}

beforeAll(async () => { await request(app).get('/api/auth/me'); });

describe('class reminder emails', () => {
  it('are sent one hour ahead to every registered learner, once', async () => {
    expect(REMINDER_WINDOW_MS).toBe(60 * 60 * 1000);
    enrol('r1@example.com'); enrol('r2@example.com'); enrol('r3@example.com', 'pending');
    session('Hour class', 55); session('Later class', 120); session('Past class', -5);
    const first = await processReminderEmails(NOW);
    expect(first.classes).toBe(1);
    expect(sent.filter((s) => s.endsWith('|Hour class')).sort()).toEqual(['r1@example.com|Hour class', 'r2@example.com|Hour class']);
    expect(sent.some((s) => s.endsWith('Later class') || s.endsWith('Past class'))).toBe(false);
    expect(sent.some((s) => s.startsWith('r3@'))).toBe(false);
    const again = await processReminderEmails(NOW + 60000);
    expect(again).toEqual({ classes: 0, emails: 0 });
  });

  it('wait for their turn: a class two hours away is sent once it is within the hour', async () => {
    const before = sent.length;
    const later = await processReminderEmails(NOW + 70 * 60000);
    expect(later.classes).toBe(1);
    expect(sent.slice(before).every((s) => s.endsWith('|Later class'))).toBe(true);
  });

  it('can only be run with the cron secret', async () => {
    process.env.CRON_SECRET = 'a-long-test-secret-value';
    expect(cronAllowed('Bearer a-long-test-secret-value')).toBe(true);
    expect(cronAllowed('Bearer wrong')).toBe(false);
    expect((await request(app).post('/api/cron/reminders')).status).toBe(401);
    expect((await request(app).post('/api/cron/reminders').set('Authorization', 'Bearer a-long-test-secret-value')).status).toBe(200);
  });
});
