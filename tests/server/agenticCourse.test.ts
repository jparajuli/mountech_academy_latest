import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';
import { agenticAi, agenticCourseFields, AGENTIC_COURSE_ID as ID } from '../../server/data/drafts/agenticAi';
import { AGENTIC_SETTING, agenticBlockedReason, importAgentic, original } from '../../server/db/importAgentic';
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

describe('Agentic AI & Multi-Agent Systems, 8-module design', () => {
  it('replaces the four-module outline with eight modules and the new course text', () => {
    expect(lessons().map((l) => l.title)).toEqual(agenticAi.modules.map((m) => m.title));
    expect(lessons()).toHaveLength(8);
    const c = course();
    expect(c.description).toBe(agenticCourseFields.description);
    expect(JSON.parse(c.skillsAcquired)).toHaveLength(6);
    expect(JSON.parse(c.syllabus)).toHaveLength(8);
    expect(c.lessonCount).toBe('8 modules');
    expect(c.duration).toBe('40 hours');
    expect(c.price_label).toBe('NPR 10,000 / USD 100');
    expect(db.prepare("SELECT value FROM site_settings WHERE key = ?").get(AGENTIC_SETTING)).toMatchObject({ value: expect.stringMatching(/^done/) });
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

  it('is applied once; a restart changes nothing', () => {
    const before = JSON.stringify([lessons(), db.prepare('SELECT COUNT(*) AS n FROM exam_questions').get()]);
    importDrafts(db); importDrafts(db);
    expect(JSON.stringify([lessons(), db.prepare('SELECT COUNT(*) AS n FROM exam_questions').get()])).toBe(before);
  });

  it('does not touch a course that learners have started, and says why', () => {
    const newOutline = course().syllabus;
    db.prepare('UPDATE courses SET syllabus = ? WHERE id = ?').run(original().syllabus, ID); // as if the course still had the website's first outline
    db.prepare("INSERT OR REPLACE INTO course_progress (email, course_id, completed_json, last_opened_at) VALUES ('agentic-reader@example.com', ?, '[1]', datetime('now'))").run(ID);
    expect(agenticBlockedReason(db)).toBe('learners have completed lessons');
    const lessonsBefore = JSON.stringify(lessons());
    db.prepare('DELETE FROM site_settings WHERE key = ?').run(AGENTIC_SETTING);
    importAgentic(db);
    expect(JSON.stringify(lessons())).toBe(lessonsBefore);
    expect(db.prepare('SELECT value FROM site_settings WHERE key = ?').get(AGENTIC_SETTING)).toEqual({ value: 'skipped: learners have completed lessons' });
    db.prepare('DELETE FROM course_progress WHERE email = ? AND course_id = ?').run('agentic-reader@example.com', ID);
    db.prepare('UPDATE courses SET syllabus = ? WHERE id = ?').run(newOutline, ID);
    db.prepare('UPDATE site_settings SET value = ? WHERE key = ?').run('done: restored by test', AGENTIC_SETTING);
  });

  it('replaces draft text that was only published, retries a skipped run, and keeps what a person wrote', () => {
    const newOutline = course().syllabus;
    db.prepare('UPDATE courses SET syllabus = ? WHERE id = ?').run(original().syllabus, ID);
    db.prepare('UPDATE lesson_notes SET published = 1 WHERE lesson_id IN (SELECT id FROM lessons WHERE course_id = ?)').run(ID);
    db.prepare('UPDATE exams SET is_published = 1 WHERE course_id = ?').run(ID);
    db.prepare("UPDATE materials SET published = 1 WHERE lesson_id IN (SELECT id FROM lessons WHERE course_id = ?)").run(ID);
    expect(agenticBlockedReason(db)).toBeNull();

    // a person rewrote a note: kept
    const note = db.prepare('SELECT lesson_id FROM lesson_notes WHERE lesson_id IN (SELECT id FROM lessons WHERE course_id = ?) LIMIT 1').get(ID) as any;
    db.prepare("UPDATE lesson_notes SET updated_by = 'someone@example.com' WHERE lesson_id = ?").run(note.lesson_id);
    expect(agenticBlockedReason(db)).toBe('notes were edited by a person');
    db.prepare("UPDATE lesson_notes SET updated_by = 'draft' WHERE lesson_id = ?").run(note.lesson_id);

    // a skipped run is tried again on the next start, and now goes through
    db.prepare('UPDATE site_settings SET value = ? WHERE key = ?').run('skipped: notes were edited or published', AGENTIC_SETTING);
    importDrafts(db); // the startup step: the rebuild, then the new drafts
    expect(db.prepare('SELECT value FROM site_settings WHERE key = ?').get(AGENTIC_SETTING)).toMatchObject({ value: expect.stringMatching(/^done/) });
    expect(lessons()).toHaveLength(8);
    expect(db.prepare('SELECT COUNT(*) AS n FROM lesson_notes n JOIN lessons l ON l.id = n.lesson_id WHERE l.course_id = ? AND n.published = 0').get(ID)).toEqual({ n: 8 });
    expect(db.prepare('SELECT COUNT(*) AS n FROM exams WHERE course_id = ? AND is_published = 1').get(ID)).toEqual({ n: 0 });
    expect(course().syllabus).toBe(newOutline);
  });

  it('keeps an outline that a person edited, and notes that were published or edited', () => {
    const note = db.prepare('SELECT lesson_id FROM lesson_notes WHERE lesson_id IN (SELECT id FROM lessons WHERE course_id = ?) LIMIT 1').get(ID) as any;
    db.prepare('UPDATE lesson_notes SET updated_by = ? WHERE lesson_id = ?').run('someone@example.com', note.lesson_id);
    expect(agenticBlockedReason(db)).toBe('the outline was changed by a person'); // the outline check comes first
    db.prepare("UPDATE lesson_notes SET updated_by = 'draft' WHERE lesson_id = ?").run(note.lesson_id);
    const old = course().syllabus;
    db.prepare('UPDATE courses SET syllabus = ? WHERE id = ?').run(JSON.stringify([{ chapter: 'Module 1', title: 'Mine', description: '' }]), ID);
    expect(agenticBlockedReason(db)).toBe('the outline was changed by a person');
    db.prepare('UPDATE courses SET syllabus = ? WHERE id = ?').run(old, ID);
    // the live course now holds the new outline, so it is no longer the website's first one: nothing may run twice
    expect(agenticBlockedReason(db)).toBe('the outline was changed by a person');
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
