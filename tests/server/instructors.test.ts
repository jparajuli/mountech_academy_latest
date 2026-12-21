import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import request from 'supertest';

const outbox: any[] = [];
let mailDown = false;
vi.mock('nodemailer', () => ({
  default: {
    createTransport: () => ({
      sendMail: async (message: any) => {
        if (mailDown) throw new Error('mail server down');
        outbox.push(message);
      },
    }),
  },
}));

import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';

const as = (email: string) => ({ Authorization: `Bearer ${createToken({ email, name: 'x' })}` });
const admin = () => as('admin@mountech.academy');
const FIRST = 'agentic-ai-multi-agent-systems';
const SECOND = 'machine-learning-engineering';

const add = (body: object, headers = admin()) =>
  request(app).post('/api/admin/instructors').set(headers).send({ academic_title: 'Lecturer', ...body });
const profile = (email: string) => db.prepare('SELECT * FROM instructor_profiles WHERE user_email = ?').get(email) as any;
const edit = (email: string, body: object, headers = admin()) =>
  request(app).put(`/api/instructors/${profile(email).id}`).set(headers)
    .send({ full_name: profile(email).full_name, academic_title: 'Lecturer', ...body });

beforeAll(async () => {
  Object.assign(process.env, {
    SMTP_HOST: 'smtp.test', SMTP_PORT: '587', SMTP_USER: 'u', SMTP_PASS: 'p',
    SMTP_FROM_EMAIL: 'academy@example.org', APP_URL: 'https://academy.example.org',
  });
  await request(app).get('/api/auth/me').set(admin());
  await request(app).post('/api/auth/register').send({ email: 'learner@teach.test', name: 'Learner', password: 'secret123' });
});
beforeEach(() => { outbox.length = 0; mailDown = false; });

describe('adding an instructor', () => {
  it('is for admins only', async () => {
    expect((await add({ user_email: 'no@teach.test', full_name: 'No' }, as('learner@teach.test'))).status).toBe(403);
    expect((await add({ user_email: 'no@teach.test', full_name: 'No' }, {} as any)).status).toBe(401);
    expect(outbox).toHaveLength(0);
  });

  it('creates an account for someone new and emails them their courses and a password link', async () => {
    const res = await add({ user_email: 'New@Teach.test', full_name: '<b>Dr New</b>', courseIds: [FIRST] });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ emailSent: true });
    expect(res.body.inviteLink).toBeUndefined();
    expect(db.prepare('SELECT role, isVerified FROM users WHERE email = ?').get('new@teach.test')).toMatchObject({ role: 'instructor', isVerified: 0 });
    expect(outbox).toHaveLength(1);
    expect(outbox[0].to).toBe('new@teach.test');
    expect(outbox[0].subject).toContain('added as an instructor');
    expect(outbox[0].html).toContain(`https://academy.example.org/courses/${FIRST}/manage`);
    expect(outbox[0].html).toContain('resetToken=');
    expect(outbox[0].html).not.toContain('<b>Dr New</b>');
    expect(db.prepare("SELECT 1 FROM change_log WHERE action = 'Added an instructor'").get()).toBeTruthy();
  });

  it('turns an existing learner into an instructor and emails them without a password link', async () => {
    expect((await add({ user_email: 'learner@teach.test', full_name: 'Learner' })).status).toBe(201);
    expect(db.prepare('SELECT role FROM users WHERE email = ?').get('learner@teach.test')).toMatchObject({ role: 'instructor' });
    expect(outbox).toHaveLength(1);
    // registered, but the address was never confirmed, so they get a link
    expect(outbox[0].html).toContain('No course has been assigned');
    db.prepare("UPDATE users SET isVerified = 1 WHERE email = 'learner@teach.test'").run();
    outbox.length = 0;
    await request(app).post(`/api/admin/instructors/${profile('learner@teach.test').id}/notify`).set(admin());
    expect(outbox[0].html).not.toContain('resetToken=');
  });

  it('hands the admin the link when the email cannot be sent', async () => {
    mailDown = true;
    const res = await add({ user_email: 'unreached@teach.test', full_name: 'Unreached' });
    expect(res.body.emailSent).toBe(false);
    expect(res.body.inviteLink).toContain('resetToken=');
  });

  it('refuses a duplicate and an unknown course, changing nothing', async () => {
    expect((await add({ user_email: 'new@teach.test', full_name: 'Again' })).status).toBe(409);
    expect((await add({ user_email: 'ghost@teach.test', full_name: 'Ghost', courseIds: ['nope'] })).status).toBe(400);
    expect(db.prepare("SELECT 1 FROM users WHERE email = 'ghost@teach.test'").get()).toBeUndefined();
    expect(outbox).toHaveLength(0);
  });
});

describe('assigning courses later', () => {
  it('emails only about courses that are new', async () => {
    expect((await edit('new@teach.test', { courseIds: [FIRST, SECOND] })).body).toMatchObject({ emailSent: true });
    expect(outbox).toHaveLength(1);
    expect(outbox[0].html).toContain(SECOND);
    expect(outbox[0].html).not.toContain(`/courses/${FIRST}/manage`);
    outbox.length = 0;
    await edit('new@teach.test', { courseIds: [FIRST, SECOND] });
    expect(outbox).toHaveLength(0);
  });

  it('cannot be done by the instructor', async () => {
    const res = await edit('learner@teach.test', { courseIds: [FIRST] }, as('learner@teach.test'));
    expect(res.status).toBe(403);
    expect(db.prepare('SELECT 1 FROM course_instructors WHERE instructor_profile_id = ?').get(profile('learner@teach.test').id)).toBeUndefined();
  });

  it('emails from Users & Access and from a cohort too', async () => {
    const res = await request(app).post('/api/admin/users').set(admin())
      .send({ name: 'Access Teacher', email: 'access@teach.test', role: 'instructor', courseIds: [SECOND] });
    expect(res.body).toMatchObject({ emailSent: true });
    expect(outbox).toHaveLength(1);
    expect(outbox[0].subject).toContain('added as an instructor');

    outbox.length = 0;
    const cohort = await request(app).post(`/api/admin/courses/${FIRST}/cohorts`).set(admin()).send({
      name: 'Spring', startDate: '2027-03-01', endDate: '2027-04-01', seats: 10, instructorProfileId: profile('learner@teach.test').id,
    });
    expect(cohort.body.emailFailed).toEqual([]);
    expect(outbox.map((m) => m.to)).toEqual(['learner@teach.test']);
  });
});

describe('what the public sees', () => {
  it('has no instructor email addresses; admins still get them', async () => {
    const open = await request(app).get('/api/instructors');
    expect(open.body.profiles.length).toBeGreaterThan(0);
    expect(JSON.stringify(open.body)).not.toContain('@teach.test');
    expect(JSON.stringify((await request(app).get('/api/instructors').set(admin())).body)).toContain('new@teach.test');
    expect((await request(app).get('/api/instructors/email/new@teach.test').set(as('access@teach.test'))).status).toBe(403);
  });

  it('shows the assigned instructor on the course, after the academy\'s own instructor', async () => {
    const list = await request(app).get('/api/public/courses');
    expect(list.body.courses.find((c: any) => c.id === FIRST).instructor).toBe('Dr. Sarbagya R. Shakya');
    const all = await request(app).get('/api/courses');
    const course = all.body.courses.find((c: any) => c.id === FIRST);
    const names = course.instructors.map((p: any) => p.name);
    expect(names[0]).toBe('Dr. Sarbagya R. Shakya');
    expect(names).toContain('<b>Dr New</b>');
  });
});

describe('an instructor filling in their own details', () => {
  const OWN = 'own@teach.test';
  const mine = (body: object, headers = as(OWN)) => request(app).put('/api/instructors/me').set(headers)
    .send({ full_name: 'Own Person', academic_title: 'Lecturer', short_bio: 'I teach.', ...body });
  const missing = async () => (await request(app).get('/api/dashboard').set(as(OWN))).body.missingProfile;

  beforeAll(async () => {
    await request(app).post('/api/auth/register').send({ email: OWN, name: 'Own Person', password: 'secret123' });
    await request(app).post('/api/auth/register').send({ email: 'pupil@teach.test', name: 'Pupil', password: 'secret123' });
    db.prepare("UPDATE users SET role = 'instructor' WHERE email = ?").run(OWN);
  });

  it('is asked for what is missing, can create the profile and then edit it', async () => {
    expect(await missing()).toEqual(['your title', 'a short bio']);
    expect((await mine({})).status).toBe(200);
    expect(profile(OWN)).toMatchObject({ full_name: 'Own Person', academic_title: 'Lecturer', short_bio: 'I teach.' });
    expect(await missing()).toEqual([]);
    expect((await mine({ academic_title: 'Instructor', linkedin_url: 'https://www.linkedin.com/in/own' })).status).toBe(200);
    expect(profile(OWN)).toMatchObject({ academic_title: 'Instructor', linkedin_url: 'https://www.linkedin.com/in/own' });
    expect(await missing()).toEqual([]);
    expect(db.prepare('SELECT COUNT(*) AS n FROM instructor_profiles WHERE user_email = ?').get(OWN)).toMatchObject({ n: 1 });
  });

  it('cannot assign courses, leave the bio empty or use a link that is not a web address', async () => {
    expect((await mine({ courseIds: [FIRST] })).status).toBe(403);
    expect((await mine({ short_bio: '  ' })).status).toBe(400);
    expect((await mine({ linkedin_url: 'javascript:alert(1)' })).status).toBe(400);
    expect((await mine({ avatar_url: 'data:text/html,x' })).status).toBe(400);
  });

  it('is only for instructors, and only for their own profile', async () => {
    expect((await mine({}, as('pupil@teach.test'))).status).toBe(403);
    expect((await mine({}, {} as any)).status).toBe(401);
    expect(profile('pupil@teach.test')).toBeUndefined();
    await add({ user_email: 'other@teach.test', full_name: 'Other' });
    expect((await edit('other@teach.test', { full_name: 'Changed' }, as(OWN))).status).toBe(403);
    expect(profile('other@teach.test').full_name).toBe('Other');
  });

  it('is invited by email to add their details', async () => {
    await add({ user_email: 'invited@teach.test', full_name: 'Invited' });
    expect(outbox[0].html).toContain('https://academy.example.org/workspace?tab=instructor-profile');
  });
});
