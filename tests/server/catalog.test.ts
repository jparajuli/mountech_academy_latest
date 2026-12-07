import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { createToken } from '../../server/middlewares/auth';
import { importCatalog, removeDuplicateLessons, HOME_DEFAULTS } from '../../server/db/importCatalog';
import { courses as samples } from '../../src/courses';
import catalog from '../../server/data/mountechCatalog.json';

const as = (email: string) => ({ Authorization: `Bearer ${createToken({ email, name: 'x' })}` });
const admin = () => as('admin@mountech.academy');
const list = async (headers: Record<string, string> = {}) => (await request(app).get('/api/courses').set(headers)).body.courses as any[];
const row = (id: string) => db.prepare('SELECT * FROM courses WHERE id = ?').get(id) as any;

const AGENTIC = 'agentic-ai-multi-agent-systems';
const SAMPLE = samples[0].id;

beforeAll(async () => {
  await request(app).get('/api/auth/me').set(admin());
  for (const name of ['old-learner', 'other-learner']) {
    await request(app).post('/api/auth/register').send({ email: `${name}@example.com`, name, password: 'secret123' });
  }
  db.prepare('INSERT INTO enrollments (email, name, courseId, courseTitle, timestamp) VALUES (?, ?, ?, ?, ?)')
    .run('old-learner@example.com', 'old-learner', SAMPLE, samples[0].title, new Date().toISOString());
});

describe('the imported catalog', () => {
  it('publishes the 12 masterclasses and 12 professions programmes, and no samples', async () => {
    const courses = await list();
    expect(courses).toHaveLength(24);
    expect(courses.filter((c) => c.type === 'Masterclass')).toHaveLength(12);
    expect(courses.filter((c) => c.type === 'Professional Programme')).toHaveLength(12);
    expect(courses.some((c) => c.isSample)).toBe(false);
  });

  it('copies the website text and fees without adding to it', async () => {
    const courses = await list();
    const source = catalog.masterclasses[0];
    const course = courses.find((c) => c.id === AGENTIC);
    expect(course).toMatchObject({
      title: source.title, description: source.subtitle, fullDescription: source.method,
      topic: source.category, duration: '40 hours', instructorName: source.instructor,
      skillsAcquired: [source.outcome], priceLabel: 'NPR 10,000 / USD 100', difficulty: '',
      rating: 0, enrolledCount: '', partnerName: null, hasContent: false,
    });
    expect(course.syllabus).toHaveLength(source.modules.length);
    for (const programme of courses.filter((c) => c.type === 'Professional Programme')) {
      expect(programme).toMatchObject({ priceLabel: 'Fee on request', isPaid: true, instructorName: '' });
    }
  });

  it('adds no invented practice exercises', () => {
    const { n } = db.prepare('SELECT COUNT(*) AS n FROM lesson_problems p JOIN lessons l ON l.id = p.lesson_id WHERE l.course_id = ?').get(AGENTIC) as any;
    expect(n).toBe(0);
  });

  it('features and sequences only published courses', async () => {
    const published = new Set((await list()).map((c) => c.id));
    const chosen = [HOME_DEFAULTS.featuredCourseIds, ...Object.values(HOME_DEFAULTS.paths)].flat();
    expect(chosen.every((id) => published.has(id))).toBe(true);
  });

  it('keeps registration pending, including when the fee is on request', async () => {
    const res = await request(app).post('/api/checkout/manual').set(as('other-learner@example.com'))
      .send({ courseId: 'ai-for-doctors-clinicians', courseTitle: 'x' });
    expect(res.status).toBe(200);
    const enrolment = db.prepare('SELECT payment_status FROM enrollments WHERE email = ? AND courseId = ?')
      .get('other-learner@example.com', 'ai-for-doctors-clinicians') as any;
    expect(enrolment.payment_status).toBe('pending');
  });
});

describe('hidden sample courses', () => {
  it('keep their records', () => {
    for (const sample of samples) expect(row(sample.id).is_locked).toBe(1);
  });

  it('are still listed for someone already enrolled, and for nobody else', async () => {
    expect((await list(as('old-learner@example.com'))).find((c) => c.id === SAMPLE)?.isLocked).toBe(true);
    expect((await list(as('other-learner@example.com'))).some((c) => c.id === SAMPLE)).toBe(false);
    expect((await list({ Authorization: 'Bearer forged' })).some((c) => c.id === SAMPLE)).toBe(false);
  });
});

describe('running the import again', () => {
  it('keeps an admin\'s edits and republished samples', async () => {
    const course = (await list()).find((c) => c.id === AGENTIC);
    const syllabus = course.syllabus.map((m: any, i: number) => (i === 0 ? { ...m, title: 'Edited module' } : m));
    const res = await request(app).put(`/api/admin/courses/${AGENTIC}`).set(admin())
      .send({ ...course, instructors: undefined, partnerName: '', title: 'Edited title', priceLabel: 'NPR 12,000', syllabus });
    expect(res.status).toBe(200);
    await request(app).patch(`/api/admin/courses/${SAMPLE}/lock`).set(admin()).send({ isLocked: false });

    importCatalog(db);

    expect(row(AGENTIC)).toMatchObject({ title: 'Edited title', price_label: 'NPR 12,000' });
    expect(row(SAMPLE).is_locked).toBe(0);
    expect((db.prepare('SELECT COUNT(*) AS n FROM courses').get() as any).n).toBe(24 + samples.length);
    expect((db.prepare('SELECT title FROM lessons WHERE course_id = ? AND order_index = 1').get(AGENTIC) as any).title).toBe('Edited module');
  });

  it('only lets an admin edit a course', async () => {
    expect((await request(app).put(`/api/admin/courses/${AGENTIC}`).set(as('other-learner@example.com')).send({})).status).toBe(403);
    expect((await request(app).put(`/api/admin/courses/${AGENTIC}`).send({})).status).toBe(401);
  });
});

describe('modules added twice by two server starts', () => {
  it('are removed, keeping any copy that has material', () => {
    const id = 'machine-learning-engineering';
    const rows = () => db.prepare('SELECT * FROM lessons WHERE course_id = ? ORDER BY order_index, id').all(id) as any[];
    const before = rows();
    const copy = db.prepare('INSERT INTO lessons (course_id, chapter, title, description, order_index, document_key) VALUES (?, ?, ?, ?, ?, ?)');
    before.forEach((l, i) => copy.run(id, l.chapter, l.title, l.description, l.order_index, i === 0 ? 'notes.pdf' : null));

    removeDuplicateLessons(db);

    const after = rows();
    expect(after).toHaveLength(before.length + 1);
    expect(after.filter((l) => l.document_key)).toHaveLength(1);
    expect(after.filter((l) => !l.document_key).map((l) => l.id)).toEqual(before.map((l) => l.id));
  });
});
