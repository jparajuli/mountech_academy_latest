import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';
import { pythonFirstSteps as draft } from '../../server/data/drafts/pythonFirstSteps';

// Lecture slides are served by the academy, only to people who may open the module, with the same checks as a notebook.
const ID = draft.courseId;
const as = (email: string) => ({ Authorization: `Bearer ${createToken({ email, name: 'x' })}` });
const admin = () => as('admin@mountech.academy');
const asha = () => as('asha-slides@example.com');
const outsider = () => as('olu-slides@example.com');

const itemOf = (moduleIndex: number) => db.prepare(`
  SELECT m.id FROM materials m JOIN lessons l ON l.id = m.lesson_id WHERE l.course_id = ? AND l.order_index = ? AND m.title = 'Lecture slides'
`).get(ID, moduleIndex + 1) as { id: number };
// What a browser does: ask the classroom for the link, then open the link with no login header at all
const linkFor = async (who: () => Record<string, string>, moduleIndex: number) => {
  const res = await request(app).get(`/api/courses/${ID}/materials/${itemOf(moduleIndex).id}/open`).set(who());
  return res;
};
const pass = (email: string, moduleIndex: number) => {
  const quiz = db.prepare("SELECT e.id FROM exams e JOIN lessons l ON l.id = e.lesson_id WHERE e.course_id = ? AND l.order_index = ? AND e.is_published = 1").get(ID, moduleIndex + 1) as { id: number };
  db.prepare("INSERT INTO exam_attempts (exam_id, user_id, score, passed, completed_at) VALUES (?, ?, 90, 1, datetime('now'))").run(quiz.id, email);
};

beforeAll(async () => {
  await request(app).get('/api/auth/me').set(admin());
  for (const who of ['asha-slides', 'olu-slides']) {
    await request(app).post('/api/auth/register').send({ email: `${who}@example.com`, name: who, password: 'secret123' });
  }
  await request(app).post(`/api/admin/courses/${ID}/publish-drafts`).set(admin());
  db.prepare('UPDATE courses SET is_locked = 0 WHERE id = ?').run(ID);
  await request(app).post('/api/enroll').set(asha()).send({ courseId: ID, courseTitle: draft.title });
});

describe('protected lecture slides', () => {
  it('gives an enrolled learner a short-lived link that opens the slides without a login header', async () => {
    const res = await linkFor(asha, 0);
    expect(res.status).toBe(200);
    expect(res.body.kind).toBe('link');
    expect(res.body.url).toMatch(new RegExp(`^/api/courses/${ID}/slides/${itemOf(0).id}\\?t=`));
    expect(res.body.url).not.toContain('claude.ai');
    const page = await request(app).get(res.body.url);
    expect(page.status).toBe(200);
    expect(page.headers['content-type']).toContain('text/html');
    expect(page.headers['cache-control']).toContain('no-store');
    expect(page.headers['x-robots-tag']).toContain('noindex');
    expect(page.text).toContain('Module 0');
    expect(page.text).not.toContain('{{BACK}}');
    expect(page.text).toContain(`/courses/${ID}/learn?section=modules`);
  });

  it('refuses a bare address, a made-up link and a link made for another item', async () => {
    const id = itemOf(0).id;
    expect((await request(app).get(`/api/courses/${ID}/slides/${id}`)).status).toBe(401);
    expect((await request(app).get(`/api/courses/${ID}/slides/${id}?t=not-a-token`)).status).toBe(401);
    // a login token is not a slides link
    const login = createToken({ email: 'asha-slides@example.com', name: 'x' });
    expect((await request(app).get(`/api/courses/${ID}/slides/${id}?t=${login}`)).status).toBe(401);
    // a link for module 0 does not open module 1, even for the same person
    pass('asha-slides@example.com', 0);
    const link = (await linkFor(asha, 0)).body.url as string;
    const other = link.replace(`/slides/${id}?`, `/slides/${itemOf(1).id}?`);
    expect((await request(app).get(other)).status).toBe(401);
  });

  it('does not give a link to someone who is not enrolled', async () => {
    const res = await linkFor(outsider, 0);
    expect(res.status).toBe(403);
    expect(res.body.url).toBeUndefined();
  });

  it('does not serve slides to a person who lost access after the link was made', async () => {
    const link = (await linkFor(asha, 0)).body.url as string;
    expect((await request(app).get(link)).status).toBe(200);
    db.prepare("UPDATE enrollments SET payment_status = 'pending' WHERE LOWER(email) = 'asha-slides@example.com' AND courseId = ?").run(ID);
    expect((await request(app).get(link)).status).toBe(403);
    db.prepare("UPDATE enrollments SET payment_status = NULL WHERE LOWER(email) = 'asha-slides@example.com' AND courseId = ?").run(ID);
    db.prepare("UPDATE users SET is_active = 0 WHERE email = 'asha-slides@example.com'").run();
    expect((await request(app).get(link)).status).toBe(403);
    db.prepare("UPDATE users SET is_active = 1 WHERE email = 'asha-slides@example.com'").run();
  });

  it('holds back the slides of a module until the quiz before it is passed', async () => {
    // module 1 is open for asha because module 0 was passed above; module 2 is not
    expect((await linkFor(asha, 1)).status).toBe(200);
    const locked = await linkFor(asha, 2);
    expect(locked.status).toBe(403);
    // even with a valid link for another module, the server checks the module of this item
    const mine = (await linkFor(asha, 1)).body.url as string;
    db.prepare("DELETE FROM exam_attempts WHERE user_id = 'asha-slides@example.com'").run();
    expect((await request(app).get(mine)).status).toBe(403);
  });

  it('keeps hidden slides hidden from learners, and lets staff look', async () => {
    const id = itemOf(3).id;
    db.prepare("UPDATE materials SET published = 0 WHERE id = ?").run(id);
    const staff = await linkFor(admin, 3);
    expect(staff.status).toBe(200);
    expect((await request(app).get(staff.body.url)).status).toBe(200);
    expect((await linkFor(asha, 3)).status).toBe(404);
    db.prepare("UPDATE materials SET published = 1 WHERE id = ?").run(id);
  });

  it('keeps working on reload through a cookie, but only for this person and still checked each time', async () => {
    const agent = request.agent(app);
    const link = (await linkFor(asha, 0)).body.url as string;
    const first = await agent.get(link);
    expect(first.status).toBe(200);
    expect(String(first.headers['set-cookie'])).toMatch(/HttpOnly/);
    // reload: the address without the token still opens, with the cookie
    expect((await agent.get(link.split('?')[0])).status).toBe(200);
    // a different browser has no cookie
    expect((await request(app).get(link.split('?')[0])).status).toBe(401);
    // the cookie does not open a module that is locked
    expect((await agent.get(`/api/courses/${ID}/slides/${itemOf(5).id}`)).status).toBe(403);
  });

  it('shows staff and learners no web address for the slides item, and the logo is public', async () => {
    const manage = await request(app).get(`/api/courses/${ID}/manage`).set(admin());
    const items = JSON.stringify(manage.body);
    expect(items).not.toContain('slides:python-first-steps');
    const logo = await request(app).get('/api/slides/logo.png');
    expect(logo.status).toBe(200);
    expect(logo.headers['content-type']).toContain('image/png');
  });
});
