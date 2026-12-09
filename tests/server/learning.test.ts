import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { setupLearningSchema } from '../../server/db/learningSchema';
import { createToken } from '../../server/middlewares/auth';
import { csvCell } from '../../server/controllers/completionController';

const people = {
  admin: 'admin@mountech.academy',
  teacher: 'teach@learn.test', // instructor of cohort courses A and the self-paced course
  other: 'otherteach@learn.test', // instructor of another course
  asha: 'asha@learn.test', // learner, course A
  binod: 'binod@learn.test', // learner, course A
  chandra: 'chandra@learn.test', // learner, self-paced course
  outsider: 'outsider@learn.test',
};
type Who = keyof typeof people;
const names: Record<string, string> = { asha: 'Asha Rai', binod: '=HYPERLINK("x")', chandra: 'Chandra Thapa' };
const as = (who: Who) => ({ Authorization: `Bearer ${createToken({ email: people[who], name: who })}` });
const get = (who: Who, url: string) => request(app).get(url).set(as(who));
const post = (who: Who, url: string, body: object = {}) => request(app).post(url).set(as(who)).send(body);
const put = (who: Who, url: string, body: object = {}) => request(app).put(url).set(as(who)).send(body);
const del = (who: Who, url: string) => request(app).delete(url).set(as(who));

const A = '/api/courses/learn-a';
const adminA = '/api/admin/courses/learn-a';
const S = '/api/courses/learn-self';
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const at = (offsetHours: number) => new Date(Date.now() + offsetHours * 3_600_000).toISOString();

let teacherProfile = 0;
let lesson = 0;
let otherLesson = 0;
let cohort = 0;
let secondCohort = 0;
const classes: number[] = [];

beforeAll(() => {
  const addUser = db.prepare(
    "INSERT OR IGNORE INTO users (email, name, passwordHash, role, isVerified, createdAt) VALUES (?, ?, 'x', ?, 1, datetime('now'))"
  );
  for (const [who, email] of Object.entries(people)) {
    const role = who === 'teacher' || who === 'other' ? 'instructor' : who === 'admin' ? 'admin' : 'student';
    addUser.run(email, names[who] || who, role);
  }

  const columns = (db.prepare('PRAGMA table_info(courses)').all() as any[]).map((c) => c.name);
  const template = db.prepare('SELECT * FROM courses LIMIT 1').get() as any;
  const syllabus = JSON.stringify([{ chapter: 'Module 1', title: 'One' }, { chapter: 'Module 2', title: 'Two' }]);
  for (const id of ['learn-a', 'learn-b', 'learn-self']) {
    const row = { ...template, id, title: id, syllabus, is_locked: 0, delivery: id === 'learn-self' ? 'self-paced' : 'cohort' };
    db.prepare(`INSERT INTO courses (${columns.join(',')}) VALUES (${columns.map(() => '?').join(',')})`)
      .run(...columns.map((c) => row[c]));
  }

  const addLesson = db.prepare("INSERT INTO lessons (course_id, chapter, title, description, order_index) VALUES (?, 'c', 't', 'd', 1)");
  lesson = Number(addLesson.run('learn-a').lastInsertRowid);
  otherLesson = Number(addLesson.run('learn-b').lastInsertRowid);

  const profile = db.prepare("INSERT INTO instructor_profiles (user_email, full_name, academic_title, short_bio) VALUES (?, ?, 'T', 'T')");
  teacherProfile = Number(profile.run(people.teacher, 'Tara Teacher').lastInsertRowid);
  const otherProfile = profile.run(people.other, 'Om Other').lastInsertRowid;
  const assign = db.prepare('INSERT INTO course_instructors (course_id, instructor_profile_id, display_order) VALUES (?, ?, 1)');
  assign.run('learn-b', otherProfile);
  assign.run('learn-self', teacherProfile);

  const enrol = db.prepare(
    "INSERT INTO enrollments (email, name, courseId, courseTitle, status, timestamp) VALUES (?, ?, ?, ?, 'Enrolled', datetime('now'))"
  );
  enrol.run(people.asha, names.asha, 'learn-a', 'learn-a');
  enrol.run(people.binod, names.binod, 'learn-a', 'learn-a');
  enrol.run(people.chandra, names.chandra, 'learn-self', 'learn-self');
});

describe('cohorts', () => {
  const body = () => ({ name: 'January', startDate: day(-30), endDate: day(10), seats: 1, instructorProfileId: teacherProfile });

  it('are created by admins only', async () => {
    for (const who of ['teacher', 'asha', 'outsider'] as const) {
      expect((await post(who, `${adminA}/cohorts`, body())).status, who).toBe(403);
    }
    expect((await post('admin', `${adminA}/cohorts`, { ...body(), endDate: day(-60) })).status).toBe(400);
    const res = await post('admin', `${adminA}/cohorts`, body());
    expect(res.status).toBe(201);
    cohort = res.body.id;
  });

  it('give their instructor the course, and no one else', async () => {
    expect((await get('teacher', `${A}/manage`)).status).toBe(200);
    for (const who of ['other', 'asha', 'outsider'] as const) {
      expect((await get(who, `${A}/manage`)).status, who).toBe(403);
      expect((await get(who, `${A}/gradebook`)).status, who).toBe(403);
    }
    // Only admins are sent the list of all instructors
    expect((await get('teacher', `${A}/manage`)).body.instructors).toBeUndefined();
    expect((await get('admin', `${A}/manage`)).body.instructors.length).toBeGreaterThan(0);
  });

  it('hold no more learners than their seats', async () => {
    const assign = (email: string, cohortId: number) => put('admin', `${adminA}/learners`, { email, cohortId });
    expect((await put('teacher', `${adminA}/learners`, { email: people.asha, cohortId: cohort })).status).toBe(403);
    expect((await assign(people.asha, cohort)).status).toBe(200);
    expect((await assign(people.asha, cohort)).status).toBe(200);
    expect((await assign(people.binod, cohort)).status).toBe(409);
    expect((await assign(people.outsider, cohort)).status).toBe(404);
    expect((await put('admin', `${adminA}/cohorts/${cohort}`, { ...body(), seats: 5 })).status).toBe(200);
    expect((await assign(people.binod, cohort)).status).toBe(200);
    expect((await put('admin', `${adminA}/cohorts/${cohort}`, { ...body(), seats: 1 })).status).toBe(409);
    expect((await del('admin', `${adminA}/cohorts/${cohort}`)).status).toBe(409);
  });
});

describe('classes and attendance', () => {
  it('are scheduled by admins, within the course', async () => {
    const session = (hours: number, cohortId: number) => ({ title: 'Class', start_time: at(hours), end_time: at(hours + 1), cohortId });
    expect((await post('teacher', `${adminA}/sessions`, session(-100, cohort))).status).toBe(403);
    expect((await post('admin', `/api/admin/courses/learn-b/sessions`, session(-100, cohort))).status).toBe(400);
    for (const hours of [-120, -96, -72, -48, -24]) {
      const res = await post('admin', `${adminA}/sessions`, session(hours, cohort));
      expect(res.status).toBe(201);
      classes.push(Number(res.body.session.id));
    }
    secondCohort = (await post('admin', `${adminA}/cohorts`, { name: 'Later', startDate: day(40), endDate: day(80), seats: 5 })).body.id;
    expect((await post('admin', `${adminA}/sessions`, session(900, secondCohort))).status).toBe(201);
  });

  it('shows a learner only their own cohort', async () => {
    const res = await get('asha', `${A}/sessions`);
    expect(res.body.sessions.map((s: any) => s.id).sort()).toEqual([...classes].sort());
    expect((await get('teacher', `${A}/sessions`)).body.sessions.length).toBe(classes.length + 1);
  });

  it('is marked by the course instructor, for learners of that class', async () => {
    const url = (id: number) => `${A}/sessions/${id}/attendance`;
    const marks = (asha: boolean, binod: boolean) => ({ marks: [{ email: people.asha, present: asha }, { email: people.binod, present: binod }] });
    for (const who of ['other', 'asha', 'outsider'] as const) {
      expect((await put(who, url(classes[0]), marks(true, true))).status, who).toBe(403);
    }
    expect((await put('teacher', url(classes[0]), { marks: [{ email: people.chandra, present: true }] })).status).toBe(400);
    expect((await put('teacher', `/api/courses/learn-self/sessions/${classes[0]}/attendance`, marks(true, true))).status).toBe(404);
    // Asha attends 4 of 5 (80%), Binod 3 of 5
    for (const [i, id] of classes.entries()) {
      expect((await put('teacher', url(id), marks(i < 4, i < 3))).status).toBe(200);
    }
    expect((await del('admin', `${adminA}/sessions/${classes[0]}`)).status).toBe(409);
  });

  it('cannot be marked before the class starts', async () => {
    const res = await post('admin', `${adminA}/sessions`, { title: 'Next', start_time: at(48), end_time: at(49), cohortId: secondCohort });
    const url = `${A}/sessions/${res.body.session.id}/attendance`;
    expect((await put('admin', url, { marks: [{ email: people.asha, present: true }] })).status).toBe(409);
    expect((await del('admin', `${adminA}/sessions/${res.body.session.id}`)).status).toBe(200);
  });
});

describe('lesson links', () => {
  const link = { kind: 'video', title: 'Recording', url: 'https://example.com/v' };

  it('are added by the course staff, with https only', async () => {
    const url = `${A}/lessons/${lesson}/resources`;
    expect((await post('asha', url, link)).status).toBe(403);
    expect((await post('other', url, link)).status).toBe(403);
    expect((await post('teacher', url, { ...link, url: 'javascript:alert(1)' })).status).toBe(400);
    expect((await post('teacher', url, { ...link, url: 'http://example.com' })).status).toBe(400);
    expect((await post('teacher', `${A}/lessons/${otherLesson}/resources`, link)).status).toBe(404);
    expect((await post('teacher', url, link)).status).toBe(201);
  });

  it('are shown to the learner under the module', async () => {
    const res = await get('asha', `${A}/classroom`);
    expect(res.body.modules[0].materials).toMatchObject([{ kind: 'link', title: link.title, linkType: 'video' }]);
    expect(JSON.stringify(res.body.modules[0].materials)).not.toContain(link.url); // the address is given only when the link is opened
    expect((await get('outsider', `${A}/classroom`)).status).toBe(403);
  });
});

describe('submissions', () => {
  const work = (kind: string) => ({ kind, url: `https://example.com/${kind}` });
  let capstone = 0;

  it('come from learners of the course only', async () => {
    expect((await post('outsider', `${A}/submissions`, work('capstone'))).status).toBe(403);
    expect((await post('teacher', `${A}/submissions`, work('capstone'))).status).toBe(403);
    expect((await post('asha', `${A}/submissions`, { kind: 'capstone', url: 'ftp://x' })).status).toBe(400);
    capstone = (await post('asha', `${A}/submissions`, work('capstone'))).body.id;
    expect((await post('asha', `${A}/submissions`, work('project'))).status).toBe(201);
  });

  it('are graded by the course staff, keeping earlier versions', async () => {
    const url = (id: number) => `${A}/submissions/${id}/grade`;
    expect((await put('asha', url(capstone), { status: 'passed' })).status).toBe(403);
    expect((await put('other', url(capstone), { status: 'passed' })).status).toBe(403);
    expect((await put('teacher', url(capstone), { status: 'needs_work', feedback: 'Add tests' })).status).toBe(200);
    const again = (await post('asha', `${A}/submissions`, work('capstone'))).body.id;
    expect((await put('teacher', url(capstone), { status: 'passed' })).status).toBe(409);
    expect((await put('teacher', url(again), { status: 'passed', grade: 88, feedback: 'Good' })).status).toBe(200);
    expect((await post('asha', `${A}/submissions`, work('capstone'))).status).toBe(409);
    const mine = (await get('asha', `${A}/classroom`)).body.submissions.filter((s: any) => s.kind === 'capstone');
    expect(mine.map((s: any) => s.status)).toEqual(['passed', 'needs_work']);
  });
});

describe('completion and certificates', () => {
  it('cannot be claimed by the learner', async () => {
    expect((await post('asha', '/api/complete', { courseId: 'learn-a' })).status).toBe(404);
    expect((await get('asha', `${A}/certificate`)).status).toBe(403);
  });

  it('waits for the cohort to end', async () => {
    const res = await get('asha', `${A}/classroom`);
    expect(res.body.checks.filter((c: any) => !c.met).map((c: any) => c.key)).toEqual(['cohort']);
    expect(res.body.certificate).toBeNull();
  });

  it('needs 80% attendance', async () => {
    const b = (await post('binod', `${A}/submissions`, { kind: 'capstone', url: 'https://example.com/b' })).body.id;
    await put('teacher', `${A}/submissions/${b}/grade`, { status: 'passed' });
    await post('binod', `${A}/submissions`, { kind: 'project', url: 'https://example.com/bp' });
    db.prepare('UPDATE cohorts SET end_date = ? WHERE id = ?').run(day(-1), cohort);

    expect((await get('asha', `${A}/classroom`)).body.certificate.code).toMatch(/^MTA-[A-Z2-9]{10}$/);
    const binod = await get('binod', `${A}/classroom`);
    expect(binod.body.certificate).toBeNull();
    expect(binod.body.checks.find((c: any) => c.key === 'attendance').met).toBe(false);
  });

  it('uses lesson completion for self-paced courses', async () => {
    const c = (await post('chandra', `${S}/submissions`, { kind: 'capstone', url: 'https://example.com/c' })).body.id;
    await post('chandra', `${S}/submissions`, { kind: 'project', url: 'https://example.com/cp' });
    await put('teacher', `${S}/submissions/${c}/grade`, { status: 'passed' });
    await put('chandra', `${S}/progress`, { completed: [0] });
    expect((await get('chandra', `${S}/classroom`)).body.certificate).toBeNull();
    await put('chandra', `${S}/progress`, { completed: [0, 1] });
    expect((await get('chandra', `${S}/classroom`)).body.certificate).not.toBeNull();
  });

  it('can be checked by anyone, showing only name, course, date and instructor', async () => {
    const { code } = (await get('asha', `${A}/classroom`)).body.certificate;
    const res = await request(app).get(`/api/certificates/${code.toLowerCase()}`);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(['courseTitle', 'instructorName', 'issuedAt', 'learnerName', 'success', 'valid']);
    expect(res.body).toMatchObject({ valid: true, learnerName: 'Asha Rai', courseTitle: 'learn-a', instructorName: 'Tara Teacher' });
    expect((await request(app).get('/api/certificates/MTA-NOTREAL000')).status).toBe(404);
  });

  it('gives link crawlers a preview, and leaves people on the normal page', async () => {
    const { code, url } = (await get('asha', `${A}/classroom`)).body.certificate;
    expect(url).toContain(`/certificates/${code}`);
    const crawl = (path: string) => request(app).get(path).set('User-Agent', 'LinkedInBot/1.0 (compatible)');
    for (const path of [`/certificates/${code}`, `/api/share/certificates/${code}`]) {
      const res = await crawl(path);
      expect(res.status).toBe(200);
      expect(res.text).toContain('content="Asha Rai completed learn-a"');
      expect(res.text).toContain('/certificate-share.png');
      expect(res.text).not.toContain(people.asha);
    }
    expect((await crawl('/certificates/MTA-NOTREAL000')).status).toBe(404);
    expect((await request(app).get(`/certificates/${code}`)).text).not.toContain('Asha Rai');
  });

  it('downloads as a PDF for its owner', async () => {
    const res = await get('asha', `${A}/certificate`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect((await get('asha', `${A}/certificate`)).status).toBe(409);
    expect((await get('asha', `${A}/certificate?confirm=true`)).status).toBe(200);
    expect((await request(app).get(`${A}/certificate`)).status).toBe(401);
    expect((await get('binod', `${A}/certificate`)).status).toBe(403);
  });

  it('can be withdrawn and restored by an admin only', async () => {
    const { code } = (await get('asha', `${A}/classroom`)).body.certificate;
    expect((await post('teacher', `/api/admin/certificates/${code}/withdraw`)).status).toBe(403);
    expect((await post('admin', `/api/admin/certificates/${code}/withdraw`)).status).toBe(200);
    expect((await request(app).get(`/api/certificates/${code}`)).body.valid).toBe(false);
    expect((await get('asha', `${A}/certificate?confirm=true`)).status).toBe(403);
    // Not replaced with a new one
    expect((await get('asha', `${A}/classroom`)).body.certificate).toMatchObject({ code, withdrawn: true });
    expect((await post('admin', `/api/admin/certificates/${code}/restore`)).status).toBe(200);
    expect((await request(app).get(`/api/certificates/${code}`)).body.valid).toBe(true);
  });

  it('gives earlier downloaded certificates a code, once', () => {
    db.prepare("INSERT INTO users (email, name, passwordHash, role, isVerified, createdAt) VALUES ('old@learn.test', 'Old', 'x', 'student', 1, datetime('now'))").run();
    db.prepare(
      "INSERT INTO enrollments (email, name, courseId, courseTitle, status, timestamp, certificate_downloaded_at) VALUES ('old@learn.test', 'Old', 'learn-b', 'B', 'Completed', datetime('now'), '2026-01-05 10:00:00')"
    ).run();
    setupLearningSchema(db);
    setupLearningSchema(db);
    expect(db.prepare("SELECT COUNT(*) AS n FROM certificates WHERE email = 'old@learn.test'").get()).toMatchObject({ n: 1 });
  });
});

describe('course list', () => {
  it('shows the next cohort dates, without learner numbers', async () => {
    const res = await request(app).get('/api/courses');
    const course = res.body.courses.find((c: any) => c.id === 'learn-a');
    expect(course.nextCohort).toEqual({ startDate: day(40), endDate: day(80), full: false });
  });
});

describe('gradebook', () => {
  it('is exported to CSV by admins only, with formulas defused', async () => {
    expect((await get('teacher', `${adminA}/gradebook.csv`)).status).toBe(403);
    const res = await get('admin', `${adminA}/gradebook.csv`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text).toContain('"Asha Rai","asha@learn.test","January","4","5","80"');
    expect(res.text).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+1')).toBe(`"'+1"`);
    expect(csvCell(null)).toBe('""');
  });

  it('records the changes made', () => {
    const actions = (db.prepare('SELECT DISTINCT action FROM change_log').all() as any[]).map((r) => r.action);
    for (const action of ['Created a cohort', 'Scheduled a class', 'Marked attendance', 'Graded a submission', 'Withdrew a certificate']) {
      expect(actions).toContain(action);
    }
  });
});
