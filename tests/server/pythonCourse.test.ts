import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';
import { importDrafts } from '../../server/db/importDrafts';
import { pythonFirstSteps as draft } from '../../server/data/drafts/pythonFirstSteps';
import { linkProvider, providerLabel } from '../../server/utils/materialRules';

const ID = draft.courseId;
const as = (email: string) => ({ Authorization: `Bearer ${createToken({ email, name: 'x' })}` });
const admin = () => as('admin@mountech.academy');
const learner = () => as('python-learner@example.com');
const count = (sql: string, ...args: unknown[]) => (db.prepare(sql).get(...args) as { n: number }).n;

beforeAll(async () => {
  await request(app).get('/api/auth/me').set(admin());
  await request(app).post('/api/auth/register').send({ email: 'python-learner@example.com', name: 'python-learner', password: 'secret123' });
});

describe('the Python First Steps course draft', () => {
  it('is added as a hidden course with eight modules and nothing invented', () => {
    const c = db.prepare('SELECT * FROM courses WHERE id = ?').get(ID) as any;
    expect(c.title).toBe('Python First Steps with AI Tools');
    expect(c.is_locked).toBe(1);
    expect([c.rating, c.enrolledCount, c.partnerName, c.instructorName, c.price, c.isPaid, c.price_label]).toEqual([0, '', null, '', 0, 0, '']);
    const syllabus = JSON.parse(c.syllabus);
    expect(syllabus.map((m: any) => m.chapter)).toEqual(['Module 0', 'Module 1', 'Module 2', 'Module 3', 'Module 4', 'Module 5', 'Module 6', 'Module 7']);
    const lessons = db.prepare('SELECT title, order_index FROM lessons WHERE course_id = ? ORDER BY order_index').all(ID) as any[];
    expect(lessons.map((l) => l.title)).toEqual(draft.modules.map((m) => m.title));
    expect(lessons.map((l) => l.order_index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(JSON.parse(c.skillsAcquired)).toHaveLength(6);
  });

  it('arrives unpublished: notes, links and one 5-question quiz for each module', () => {
    const notes = db.prepare('SELECT n.published, n.body FROM lesson_notes n JOIN lessons l ON l.id = n.lesson_id WHERE l.course_id = ?').all(ID) as any[];
    expect(notes).toHaveLength(8);
    expect(notes.every((n) => n.published === 0 && n.body.length > 1000 && n.body.length <= 20000)).toBe(true);
    const exams = db.prepare("SELECT * FROM exams WHERE course_id = ? ORDER BY id").all(ID) as any[];
    expect(exams).toHaveLength(8);
    expect(exams.every((e) => e.is_published === 0 && e.exam_type === 'lesson' && e.lesson_id)).toBe(true);
    expect(exams[0].title).toBe('Module 0 quiz: Setup and the AI Mindset');
    for (const e of exams) expect(count('SELECT COUNT(*) AS n FROM exam_questions WHERE exam_id = ?', e.id)).toBe(5);
    const links = db.prepare('SELECT m.* FROM materials m JOIN lessons l ON l.id = m.lesson_id WHERE l.course_id = ?').all(ID) as any[];
    const colab = links.filter((m) => m.title !== 'Lecture slides');
    expect(colab).toHaveLength(11);
    expect(colab.every((m) => m.kind === 'link' && m.published === 0 && m.status === 'ready' && m.provider === 'google_colab')).toBe(true);
    expect(colab.every((m) => /^https:\/\/colab\.research\.google\.com\/drive\/[\w-]+$/.test(m.url))).toBe(true);
  });

  it('has a right answer in each question, and not in the same place every time', () => {
    for (const quiz of draft.modules.map((m) => m.quiz!)) {
      for (const [question, options, answer] of quiz) {
        expect(new Set(options).size, question).toBe(4);
        expect(options[answer], question).toBeTruthy();
      }
    }
    const rows = db.prepare('SELECT q.options, q.correct_answer FROM exam_questions q JOIN exams e ON e.id = q.exam_id WHERE e.course_id = ?').all(ID) as any[];
    const places = rows.map((r) => JSON.parse(r.options).indexOf(r.correct_answer));
    expect(places).not.toContain(-1);
    for (const place of [0, 1, 2, 3]) expect(places.filter((p) => p === place)).toHaveLength(10);
  });

  it('is not shown to the public or to a learner, but an admin can find it', async () => {
    expect((await request(app).get('/api/public/courses')).body.courses.map((c: any) => c.id)).not.toContain(ID);
    expect((await request(app).get('/api/courses')).body.courses.map((c: any) => c.id)).not.toContain(ID);
    expect((await request(app).get('/api/courses').set(learner())).body.courses.map((c: any) => c.id)).not.toContain(ID);
    const res = await request(app).get('/api/admin/courses').set(admin());
    const row = (res.body.courses ?? res.body).find((c: any) => c.id === ID);
    expect(row, JSON.stringify(res.body).slice(0, 200)).toBeTruthy();
    expect(row.isLocked).toBe(true);
    expect(row.syllabus).toHaveLength(8);
  });

  it('is added once, and leaves alone anything an admin has changed', () => {
    db.prepare('UPDATE courses SET description = ? WHERE id = ?').run('Edited by an admin', ID);
    db.prepare('UPDATE lesson_notes SET body = ? WHERE lesson_id = (SELECT id FROM lessons WHERE course_id = ? AND order_index = 1)').run('Edited notes', ID);
    const before = [count('SELECT COUNT(*) AS n FROM lessons WHERE course_id = ?', ID), count('SELECT COUNT(*) AS n FROM exams WHERE course_id = ?', ID),
      count('SELECT COUNT(*) AS n FROM materials m JOIN lessons l ON l.id = m.lesson_id WHERE l.course_id = ?', ID)];
    importDrafts(db);
    importDrafts(db);
    const after = [count('SELECT COUNT(*) AS n FROM lessons WHERE course_id = ?', ID), count('SELECT COUNT(*) AS n FROM exams WHERE course_id = ?', ID),
      count('SELECT COUNT(*) AS n FROM materials m JOIN lessons l ON l.id = m.lesson_id WHERE l.course_id = ?', ID)];
    expect(after).toEqual(before);
    expect((db.prepare('SELECT description FROM courses WHERE id = ?').get(ID) as any).description).toBe('Edited by an admin');
    expect((db.prepare('SELECT body FROM lesson_notes WHERE lesson_id = (SELECT id FROM lessons WHERE course_id = ? AND order_index = 1)').get(ID) as any).body).toBe('Edited notes');
  });
});

describe('Google Colab links', () => {
  it('are named for the learner', () => {
    expect(linkProvider('https://colab.research.google.com/drive/abc')).toBe('google_colab');
    expect(providerLabel('google_colab')).toBe('Google Colab');
    expect(linkProvider('http://colab.research.google.com/drive/abc')).toBeNull();
    expect(linkProvider('https://colab.research.google.com.evil.example/drive/abc')).toBeNull();
  });
});
