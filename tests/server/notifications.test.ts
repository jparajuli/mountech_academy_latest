import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';

const outbox: any[] = [];
let mailDown = false;
vi.mock('nodemailer', () => ({
  default: {
    createTransport: (options: any) => ({
      sendMail: async (message: any) => {
        if (mailDown) throw new Error('mail server down');
        outbox.push({ ...message, options });
      },
    }),
  },
}));

import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';

const password = 'secret123';
let paid: { id: string; title: string };
let free: { id: string; title: string };

function account(email: string, role: string, name = 'Person') {
  db.prepare("INSERT INTO users (email, name, passwordHash, passwordAlgorithm, role, isVerified) VALUES (?, ?, ?, 'bcrypt', ?, 1)")
    .run(email, name, bcrypt.hashSync(password, 4), role);
}
const as = (email: string) => ({ Authorization: `Bearer ${createToken({ email, name: 'x' })}` });
const signIn = (email: string, pass = password) => request(app).post('/api/auth/login').send({ email, password: pass });
const checkout = (email: string, body: object) => request(app).post('/api/checkout/manual').set(as(email)).send(body);

beforeAll(() => {
  Object.assign(process.env, {
    SMTP_HOST: 'smtp.test', SMTP_PORT: '587', SMTP_USER: 'u', SMTP_PASS: 'p',
    SMTP_FROM_EMAIL: 'academy@example.org', APP_URL: 'https://academy.example.org',
  });
  paid = db.prepare('SELECT id, title FROM courses WHERE isPaid = 1 AND is_locked = 0 LIMIT 1').get() as any;
  // The samples are hidden; one is published again to stand in for a free course
  free = db.prepare('SELECT id, title FROM courses WHERE isPaid = 0 LIMIT 1').get() as any;
  db.prepare('UPDATE courses SET is_locked = 0 WHERE id = ?').run(free.id);
  account('notify-student@example.com', 'student', '<a href="https://evil.test">Click</a>');
  account('notify-teacher@example.com', 'instructor');
  account('notify-boss@example.com', 'admin');
});

beforeEach(() => { outbox.length = 0; mailDown = false; });

describe('sign-in confirmation', () => {
  it('goes to students from the official sender, with certificate checks on and names escaped', async () => {
    expect((await signIn('notify-student@example.com')).status).toBe(200);
    expect(outbox).toHaveLength(1);
    const [mail] = outbox;
    expect(mail.to).toBe('notify-student@example.com');
    expect(mail.from).toBe('"Mountech Academy" <academy@example.org>');
    expect(mail.options.tls).toBeUndefined();
    expect(mail.html).toContain('https://academy.example.org');
    expect(mail.html).not.toContain('<a href="https://evil.test">');
  });

  it('lists an instructor\'s courses', async () => {
    await signIn('notify-teacher@example.com');
    expect(outbox).toHaveLength(1);
    expect(outbox[0].html).toContain('as an instructor');
  });

  it('is not sent to admins or after a wrong password', async () => {
    await signIn('notify-boss@example.com');
    await signIn('notify-student@example.com', 'wrong-password');
    expect(outbox).toHaveLength(0);
  });

  it('never blocks signing in when mail fails', async () => {
    mailDown = true;
    expect((await signIn('notify-student@example.com')).status).toBe(200);
  });
});

describe('paid registration', () => {
  it('returns no bank details and emails once, using the real course title', async () => {
    const body = { courseId: paid.id, courseTitle: 'Send money to account 999' };
    const first = await checkout('notify-student@example.com', body);
    expect(first.status).toBe(200);
    expect(Object.keys(first.body).sort()).toEqual(['amount', 'payment_reference', 'success']);
    await checkout('notify-student@example.com', body);

    expect(outbox).toHaveLength(1);
    expect(outbox[0].subject).toContain('Payment pending');
    expect(outbox[0].html).toContain(first.body.payment_reference);
    expect(outbox[0].html).toContain('do not send any money');
    expect(outbox[0].html).not.toContain('999');
  });

  it('reminds the student at the next sign-in, until approved', async () => {
    await signIn('notify-student@example.com');
    expect(outbox.map((m) => m.subject).sort()).toEqual(['Payment pending - Mountech Academy', 'You signed in to Mountech Academy']);

    db.prepare("UPDATE enrollments SET payment_status = 'completed' WHERE email = ?").run('notify-student@example.com');
    outbox.length = 0;
    await signIn('notify-student@example.com');
    expect(outbox).toHaveLength(1);
    expect(outbox[0].html).toContain(paid.title.split('&')[0]);
  });

  it('emails the student once when an admin approves, from either screen', async () => {
    const other = db.prepare('SELECT id, title FROM courses WHERE isPaid = 1 AND is_locked = 0 AND id != ? LIMIT 1').get(paid.id) as any;
    account('notify-buyer@example.com', 'student');
    await checkout('notify-buyer@example.com', { courseId: paid.id });
    await checkout('notify-buyer@example.com', { courseId: other.id });
    const row = db.prepare('SELECT id FROM enrollments WHERE email = ? AND courseId = ?').get('notify-buyer@example.com', paid.id) as any;
    const approve = () => request(app).post(`/api/admin/payments/approve/${row.id}`).set(as('notify-boss@example.com'));
    const save = () => request(app).put('/api/admin/users').set(as('notify-boss@example.com'))
      .send({ email: 'notify-buyer@example.com', courseIds: [paid.id, other.id] });

    outbox.length = 0;
    expect((await approve()).body.emailSent).toBe(true);
    expect((await approve()).status).toBe(400);
    expect((await save()).status).toBe(200);
    expect((await save()).status).toBe(200);

    expect(outbox.map((m) => [m.to, m.subject])).toEqual([
      ['notify-buyer@example.com', 'Your course is open - Mountech Academy'],
      ['notify-buyer@example.com', 'Your course is open - Mountech Academy'],
    ]);
  });

  it('refuses free and unknown courses', async () => {
    expect((await checkout('notify-student@example.com', { courseId: free.id })).status).toBe(400);
    expect((await checkout('notify-student@example.com', { courseId: 'nope' })).status).toBe(404);
  });
});
