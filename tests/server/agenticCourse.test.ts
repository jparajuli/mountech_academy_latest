import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';
import { agenticAi, agenticCourseFields, AGENTIC_COURSE_ID as ID, AGENTIC_COURSE_TITLE, AGENTIC_FIRST_COURSE_ID as FIRST } from '../../server/data/drafts/agenticAi';
import { AGENTIC_SETTING } from '../../server/db/importAgentic';
import { importDrafts } from '../../server/db/importDrafts';

const as = (email: string) => ({ Authorization: `Bearer ${createToken({ email, name: 'x' })}` });
const admin = () => as('admin@mountech.academy');
const reader = () => as('agentic-reader@example.com');
const course = () => db.prepare('SELECT * FROM courses WHERE id = ?').get(ID) as any;
const lessons = () => db.prepare('SELECT * FROM lessons WHERE course_id = ? ORDER BY order_index').all(ID) as any[];

beforeAll(async () => {
  await request(app).get('/api/auth/me').set(admin());
  await request(app).post('/api/auth/register').send({ email: 'agentic-reader@example.com', name: 'reader', password: 'secret123' });
});

describe('Agentic Systems & Multi-Agent Systems, the 8-module course', () => {
  it('is added as a course of its own, with the fee and instructor of the first one', () => {
    const c = course(); const first = db.prepare('SELECT * FROM courses WHERE id = ?').get(FIRST) as any;
    expect(c.title).toBe(AGENTIC_COURSE_TITLE);
    expect(c.description).toBe(agenticCourseFields.description);
    expect(JSON.parse(c.skillsAcquired)).toHaveLength(6);
    expect(JSON.parse(c.syllabus)).toHaveLength(8);
    expect(c).toMatchObject({ lessonCount: '8 modules', duration: '40 hours', price_label: first.price_label, price: first.price, isPaid: first.isPaid, instructorName: first.instructorName, is_locked: 0 });
    expect(lessons().map((l) => l.title)).toEqual(agenticAi.modules.map((m) => m.title));
    const who = (id: string) => db.prepare('SELECT instructor_profile_id FROM course_instructors WHERE course_id = ?').all(id);
    expect(who(ID)).toEqual(who(FIRST));
    expect(who(ID).length).toBeGreaterThan(0);
  });

  it('leaves the first, 4-module course exactly as it was', () => {
    const first = db.prepare('SELECT title, lessonCount FROM courses WHERE id = ?').get(FIRST) as any;
    expect(first.title).toBe('Agentic AI & Multi-Agent Systems');
    expect(db.prepare('SELECT COUNT(*) AS n FROM lessons WHERE course_id = ?').get(FIRST)).toEqual({ n: 4 });
    expect(db.prepare('SELECT COUNT(*) AS n FROM lesson_notes n JOIN lessons l ON l.id = n.lesson_id WHERE l.course_id = ?').get(FIRST)).toEqual({ n: 0 });
  });

  it('adds notes, a slides link and a Colab link under each module, all unpublished', () => {
    for (const [i, m] of agenticAi.modules.entries()) {
      const lesson = lessons()[i];
      const note = db.prepare('SELECT * FROM lesson_notes WHERE lesson_id = ?').get(lesson.id) as any;
      expect(note.published).toBe(0);
      expect(note.body).toContain('How agents fail here');
      const links = db.prepare("SELECT * FROM materials WHERE lesson_id = ? ORDER BY position").all(lesson.id) as any[];
      expect(links.map((l) => l.title)).toEqual(['Lecture slides', expect.stringMatching(/^Colab notebook/)]);
      expect(links[0]).toMatchObject({ url: `slides:${ID}:${i + 1}`, provider: 'academy', published: 0 });
      expect(links[1]).toMatchObject({ provider: 'google_colab', published: 0 });
      expect(links[1].url).toMatch(/^https:\/\/colab\.research\.google\.com\/drive\/[A-Za-z0-9_-]{20,}$/);
      expect(m.quiz!.length).toBeGreaterThanOrEqual(3);
    }
    const exams = db.prepare('SELECT * FROM exams WHERE course_id = ?').all(ID) as any[];
    expect(exams).toHaveLength(9);
    expect(exams.every((e) => e.is_published === 0)).toBe(true);
  });

  it('is added once; a restart changes nothing', () => {
    const before = JSON.stringify([lessons(), db.prepare('SELECT COUNT(*) AS n FROM courses').get(), db.prepare('SELECT COUNT(*) AS n FROM exam_questions').get()]);
    importDrafts(db); importDrafts(db);
    expect(JSON.stringify([lessons(), db.prepare('SELECT COUNT(*) AS n FROM courses').get(), db.prepare('SELECT COUNT(*) AS n FROM exam_questions').get()])).toBe(before);
    expect(db.prepare('SELECT value FROM site_settings WHERE key = ?').get(AGENTIC_SETTING)).toEqual({ value: '1' });
  });
});

describe('the slides of the new course', () => {
  it('open for an enrolled learner once shown, and carry the right module', async () => {
    db.prepare('UPDATE courses SET is_locked = 0 WHERE id = ?').run(ID);
    db.prepare("INSERT INTO enrollments (email, name, courseId, courseTitle, payment_status) VALUES ('agentic-reader@example.com', 'reader', ?, 'x', 'completed')").run(ID);
    const lesson = lessons()[2];
    const item = db.prepare("SELECT id FROM materials WHERE lesson_id = ? AND title = 'Lecture slides'").get(lesson.id) as { id: number };

    const hidden = await request(app).get(`/api/courses/${ID}/materials/${item.id}/open`).set(reader());
    expect(hidden.status).toBe(404);

    db.prepare('UPDATE materials SET published = 1 WHERE id = ?').run(item.id);
    const first = db.prepare("SELECT id FROM exams WHERE course_id = ? AND lesson_id = ?").all(ID, lessons()[1].id) as any[];
    expect(first.length).toBe(1); // module 3 follows a quiz; it is unpublished, so the lock does not apply
    const open = await request(app).get(`/api/courses/${ID}/materials/${item.id}/open`).set(reader());
    expect(open.status).toBe(200);
    const page = await request(app).get(open.body.url);
    expect(page.status).toBe(200);
    expect(page.text).toContain('Module 3: Memory and agentic RAG');
    expect(page.text).toContain('id="nav-next"');
    expect(page.text).not.toContain('Python First Steps');
  });

  it('exist for all eight modules and fit the course', async () => {
    for (let n = 1; n <= 8; n++) {
      const html = (await import('fs')).readFileSync(`server/slides/${ID}/module-${n}.html`, 'utf8');
      expect(html).toContain(`Module ${n}`);
      expect((html.match(/<section /g) ?? []).length).toBeGreaterThanOrEqual(9);
    }
  });
});
