import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { generateKeyPairSync } from 'node:crypto';
import jwt from 'jsonwebtoken';

// Storage and video hosting are replaced: no network, and each answer is chosen by the test
const store = {
  objects: new Map<string, number>(),
  muxStatus: 'preparing' as 'preparing' | 'ready' | 'errored',
  notSetUp: false,
  assets: [] as { key: string; passthrough: string }[],
};
vi.mock('../../server/utils/storage', async () => {
  const actual: any = await vi.importActual('../../server/utils/storage');
  const check = () => { if (store.notSetUp) throw new actual.NotSetUp('not set up'); };
  return {
    ...actual,
    uploadUrl: async (key: string, type: string, size: number) => { check(); return `https://r2.test/put/${key}?type=${encodeURIComponent(type)}&size=${size}`; },
    downloadUrl: async (key: string, opts: any = {}) => { check(); return `https://r2.test/get/${key}?inline=${opts.inline ? 1 : 0}`; },
    objectInfo: async (key: string) => (store.objects.has(key) ? { size: store.objects.get(key)! } : null),
    createMuxAsset: async (key: string, passthrough: string) => {
      check();
      store.assets.push({ key, passthrough });
      return { assetId: `asset-${passthrough}`, status: 'preparing', playbackId: `play-${passthrough}`, duration: null, problem: null };
    },
    getMuxAsset: async () => ({
      status: store.muxStatus, playbackId: 'play-final', duration: 93.5, problem: store.muxStatus === 'errored' ? 'Bad video' : null,
    }),
    playbackToken: (id: string) => `token-for-${id}`,
  };
});

import app from '../../server/app';
import db from '../../server/db/database';
import { setupLearningSchema } from '../../server/db/learningSchema';
import { createToken } from '../../server/middlewares/auth';
import { checkUpload, linkProvider, safeName } from '../../server/utils/materialRules';

const people = {
  admin: 'admin@mountech.academy',
  teacher: 'teach@mat.test',
  other: 'otherteach@mat.test',
  asha: 'asha@mat.test', // learner on course A
  binod: 'binod@mat.test', // learner on course B only
  pending: 'pending@mat.test', // has not paid for course A
  outsider: 'outsider@mat.test',
};
type Who = keyof typeof people;
const as = (who: Who) => ({ Authorization: `Bearer ${createToken({ email: people[who], name: who })}` });
const get = (who: Who, url: string) => request(app).get(url).set(as(who));
const post = (who: Who, url: string, body: object = {}) => request(app).post(url).set(as(who)).send(body);
const put = (who: Who, url: string, body: object = {}) => request(app).put(url).set(as(who)).send(body);
const patch = (who: Who, url: string, body: object = {}) => request(app).patch(url).set(as(who)).send(body);

const A = '/api/courses/mat-a';
const B = '/api/courses/mat-b';
let lessonA = 0;
let lessonA2 = 0;
let lessonB = 0;

// Upload one file the way the browser does it, and return its id
async function uploadFile(name = 'Week 1 slides.pdf', opts: { size?: number; arrive?: boolean; lesson?: number; who?: Who; kind?: 'file' | 'video' } = {}) {
  const { size = 5000, arrive = true, lesson = lessonA, who = 'teacher', kind = 'file' } = opts;
  const res = await post(who, `${A}/lessons/${lesson}/materials/upload`, { kind, title: 'Slides', fileName: name, size });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  const key = (db.prepare('SELECT object_key FROM materials WHERE id = ?').get(res.body.id) as any).object_key as string;
  if (arrive) store.objects.set(key, size);
  return { id: Number(res.body.id) as number, key, body: res.body };
}
const finish = (id: number, who: Who = 'teacher') => post(who, `${A}/materials/${id}/complete`);
const readyFile = async (name?: string) => {
  const up = await uploadFile(name);
  expect((await finish(up.id)).status).toBe(200);
  return up;
};
const classroom = async (who: Who, base = A) => (await get(who, `${base}/classroom`)).body;
const titlesSeenBy = async (who: Who) => (await classroom(who)).modules[0].materials.map((m: any) => m.id);

beforeAll(async () => {
  setupLearningSchema(db);
  const addUser = db.prepare("INSERT OR IGNORE INTO users (email, name, passwordHash, role, isVerified, createdAt) VALUES (?, ?, 'x', ?, 1, datetime('now'))");
  for (const [who, email] of Object.entries(people)) {
    addUser.run(email, who, who === 'teacher' || who === 'other' ? 'instructor' : who === 'admin' ? 'admin' : 'student');
  }
  const columns = (db.prepare('PRAGMA table_info(courses)').all() as any[]).map((c) => c.name);
  const template = db.prepare('SELECT * FROM courses LIMIT 1').get() as any;
  const modules = (n: number) => JSON.stringify(Array.from({ length: n }, (_, i) => ({ chapter: `Module ${i + 1}`, title: `Module ${i + 1}`, description: '' })));
  for (const [id, syllabus] of [['mat-a', modules(2)], ['mat-b', modules(1)]]) {
    const row = { ...template, id, title: `Course ${id}`, syllabus, is_locked: 0, delivery: 'self-paced' };
    db.prepare(`INSERT INTO courses (${columns.join(',')}) VALUES (${columns.map(() => '?').join(',')})`).run(...columns.map((c) => (row as any)[c]));
  }
  const profile = db.prepare("INSERT INTO instructor_profiles (user_email, full_name, academic_title, short_bio) VALUES (?, ?, 'T', 'T')");
  const teacherProfile = profile.run(people.teacher, 'Tara Teacher').lastInsertRowid;
  profile.run(people.other, 'Om Other');
  db.prepare('INSERT INTO course_instructors (course_id, instructor_profile_id, display_order) VALUES (?, ?, 1)').run('mat-a', teacherProfile);

  const enrol = db.prepare("INSERT INTO enrollments (email, name, courseId, courseTitle, status, timestamp, payment_status) VALUES (?, ?, ?, ?, 'Enrolled', datetime('now'), ?)");
  enrol.run(people.asha, 'Asha', 'mat-a', 'Course mat-a', null);
  enrol.run(people.binod, 'Binod', 'mat-b', 'Course mat-b', null);
  enrol.run(people.pending, 'Pat', 'mat-a', 'Course mat-a', 'pending');

  // Opening the manage screen creates a lesson for each module
  const lessons = async (course: string) => {
    await get('admin', `/api/courses/${course}/manage`);
    return (db.prepare('SELECT id FROM lessons WHERE course_id = ? ORDER BY order_index').all(course) as any[]).map((l) => Number(l.id));
  };
  [lessonA, lessonA2] = await lessons('mat-a');
  [lessonB] = await lessons('mat-b');
});
beforeEach(() => { store.notSetUp = false; store.muxStatus = 'preparing'; store.assets.length = 0; });

describe('upload rules', () => {
  it('allow known document and video types, and give each its own content type', () => {
    expect(checkUpload('file', 'Notes.PDF', 1000)).toMatchObject({ ok: true, contentType: 'application/pdf' });
    expect(checkUpload('file', 'lab.ipynb', 1000)).toMatchObject({ ok: true });
    expect(checkUpload('video', 'Lecture 1.mp4', 1000)).toMatchObject({ ok: true, contentType: 'video/mp4' });
  });

  it('refuse other types, empty files and files over the limit', () => {
    for (const name of ['virus.exe', 'page.html', 'script.js', 'noending', 'archive.zip', 'image.svg']) {
      expect(checkUpload('file', name, 1000).ok, name).toBe(false);
    }
    expect(checkUpload('video', 'slides.pdf', 1000).ok).toBe(false);
    expect(checkUpload('file', 'a.pdf', 0).ok).toBe(false);
    expect(checkUpload('file', 'a.pdf', 101 * 1024 * 1024).ok).toBe(false);
    expect(checkUpload('video', 'a.mp4', 3 * 1024 * 1024 * 1024).ok).toBe(false);
  });

  it('clean odd characters out of file names', () => {
    expect(safeName('../../etc/passwd.pdf')).not.toMatch(/[/\\]|\.\./);
    expect(safeName('Week 1 – "slides" <final>.pdf')).toBe('Week 1 _ _slides_ _final_.pdf');
    expect(safeName('.hidden.pdf')).toBe('hidden.pdf');
  });

  it('recognise Google Drive, YouTube and Vimeo links over https only', () => {
    expect(linkProvider('https://drive.google.com/file/d/1/view')).toBe('google_drive');
    expect(linkProvider('https://docs.google.com/presentation/d/1/edit')).toBe('google_drive');
    expect(linkProvider('https://youtu.be/abc')).toBe('youtube');
    expect(linkProvider('https://vimeo.com/123')).toBe('vimeo');
    for (const bad of ['http://drive.google.com/x', 'https://drive.google.com.evil.example/x', 'https://evil.example/drive.google.com', 'javascript:alert(1)']) {
      expect(linkProvider(bad), bad).toBeNull();
    }
    expect(linkProvider('https://example.org/file.pdf')).toBeNull();
  });
});

describe('asking to upload', () => {
  it('gives course staff a short-lived upload link at a place the server chose', async () => {
    const res = await post('teacher', `${A}/lessons/${lessonA}/materials/upload`, { kind: 'file', title: 'Slides', fileName: '../../Week 1 slides.pdf', size: 5000 });
    expect(res.status).toBe(201);
    expect(res.body.headers).toEqual({ 'Content-Type': 'application/pdf' });
    const row = db.prepare('SELECT * FROM materials WHERE id = ?').get(res.body.id) as any;
    expect(row).toMatchObject({ status: 'uploading', published: 0, lesson_id: lessonA, created_by: people.teacher });
    expect(row.object_key.startsWith(`courses/mat-a/modules/${lessonA}/${row.id}-`)).toBe(true);
    expect(row.object_key.endsWith('Week_1_slides.pdf')).toBe(true);
    expect(row.object_key.slice(`courses/mat-a/modules/${lessonA}/`.length)).not.toMatch(/[/\\]/);
    expect(res.body.uploadUrl).toContain(row.object_key);
    expect(row.object_key).not.toContain('..');
  });

  it('is refused for learners, other courses’ instructors and outsiders', async () => {
    const body = { kind: 'file', title: 'x', fileName: 'a.pdf', size: 100 };
    const before = (db.prepare('SELECT COUNT(*) AS n FROM materials').get() as any).n;
    for (const who of ['asha', 'other', 'binod', 'outsider'] as const) {
      const res = await post(who, `${A}/lessons/${lessonA}/materials/upload`, body);
      expect(res.status, who).toBe(403);
    }
    expect((await request(app).post(`${A}/lessons/${lessonA}/materials/upload`).send(body)).status).toBe(401);
    expect((db.prepare('SELECT COUNT(*) AS n FROM materials').get() as any).n).toBe(before);
  });

  it('cannot reach a module of another course', async () => {
    const res = await post('teacher', `${A}/lessons/${lessonB}/materials/upload`, { kind: 'file', title: 'x', fileName: 'a.pdf', size: 100 });
    expect(res.status).toBe(404);
  });

  it('refuses the wrong type or an oversize file, and saves nothing', async () => {
    const before = (db.prepare('SELECT COUNT(*) AS n FROM materials').get() as any).n;
    const bad = [
      { kind: 'file', title: 'x', fileName: 'run.exe', size: 100 },
      { kind: 'file', title: 'x', fileName: 'big.pdf', size: 101 * 1024 * 1024 },
      { kind: 'video', title: 'x', fileName: 'huge.mp4', size: 3 * 1024 * 1024 * 1024 },
      { kind: 'video', title: 'x', fileName: 'notvideo.pdf', size: 100 },
      { kind: 'file', title: '', fileName: 'a.pdf', size: 100 },
      { kind: 'file', title: 'x', fileName: 'a.pdf', size: -5 },
    ];
    for (const body of bad) {
      expect((await post('teacher', `${A}/lessons/${lessonA}/materials/upload`, body)).status, JSON.stringify(body)).toBe(400);
    }
    expect((db.prepare('SELECT COUNT(*) AS n FROM materials').get() as any).n).toBe(before);
  });

  it('says so plainly when file storage is not set up', async () => {
    store.notSetUp = true;
    const res = await post('teacher', `${A}/lessons/${lessonA}/materials/upload`, { kind: 'file', title: 'x', fileName: 'a.pdf', size: 100 });
    expect(res.status).toBe(503);
    expect(res.body.error).toContain('not set up');
  });
});

describe('finishing an upload', () => {
  it('makes a file ready once it has really arrived', async () => {
    const up = await uploadFile();
    const res = await finish(up.id);
    expect(res.status).toBe(200);
    expect(res.body.material).toMatchObject({ status: 'ready', published: false, fileName: 'Week 1 slides.pdf' });
  });

  it('fails an item whose file did not arrive, or arrived incomplete', async () => {
    const missing = await uploadFile('missing.pdf', { arrive: false });
    expect((await finish(missing.id)).status).toBe(409);
    expect(db.prepare('SELECT status, problem FROM materials WHERE id = ?').get(missing.id)).toMatchObject({ status: 'failed' });

    const short = await uploadFile('short.pdf', { size: 5000 });
    store.objects.set(short.key, 1200);
    expect((await finish(short.id)).status).toBe(409);
    expect((db.prepare('SELECT status FROM materials WHERE id = ?').get(short.id) as any).status).toBe('failed');
  });

  it('only accepts it from staff of this course, and only once', async () => {
    const up = await uploadFile();
    for (const who of ['asha', 'other', 'outsider'] as const) expect((await finish(up.id, who)).status, who).toBe(403);
    expect((await finish(up.id)).status).toBe(200);
    expect((await finish(up.id)).status).toBe(404);
  });

  it('a course cannot finish an item of another course', async () => {
    const up = await uploadFile();
    expect((await post('admin', `${B}/materials/${up.id}/complete`)).status).toBe(404);
    expect((db.prepare('SELECT status FROM materials WHERE id = ?').get(up.id) as any).status).toBe('uploading');
  });

  it('lets the browser report a failed upload', async () => {
    const up = await uploadFile('x.pdf', { arrive: false });
    expect((await post('teacher', `${A}/materials/${up.id}/failed`)).status).toBe(200);
    expect(db.prepare('SELECT status, problem FROM materials WHERE id = ?').get(up.id)).toMatchObject({ status: 'failed', problem: 'The upload did not finish.' });
  });
});

describe('videos', () => {
  it('go to processing, then ready when the video service says so', async () => {
    const up = await uploadFile('Lecture.mp4', { kind: 'video', size: 50_000_000 });
    const res = await finish(up.id);
    expect(res.status).toBe(200);
    expect(res.body.material.status).toBe('processing');
    expect(store.assets).toEqual([{ key: up.key, passthrough: String(up.id) }]);

    store.muxStatus = 'ready';
    expect((await post('teacher', `${A}/materials/${up.id}/check`)).body.material.status).toBe('ready');
    expect(db.prepare('SELECT status, playback_id, duration_seconds FROM materials WHERE id = ?').get(up.id)).toMatchObject({ status: 'ready', playback_id: 'play-final', duration_seconds: 93.5 });
  });

  it('stay in processing while the service is still working, and fail when it reports an error', async () => {
    const up = await uploadFile('Lecture.mp4', { kind: 'video', size: 1000 });
    await finish(up.id);
    expect((await post('teacher', `${A}/materials/${up.id}/check`)).body.material.status).toBe('processing');
    store.muxStatus = 'errored';
    const res = await post('teacher', `${A}/materials/${up.id}/check`);
    expect(res.body.material).toMatchObject({ status: 'failed', problem: 'Bad video' });
  });

  it('cannot be shown to learners until ready', async () => {
    const up = await uploadFile('Lecture.mp4', { kind: 'video', size: 1000 });
    await finish(up.id);
    const res = await patch('teacher', `${A}/materials/${up.id}`, { published: true });
    expect(res.status).toBe(409);
    expect(await titlesSeenBy('asha')).not.toContain(up.id);
  });

  it('are played only with a short-lived token after the access check', async () => {
    const up = await uploadFile('Lecture.mp4', { kind: 'video', size: 1000 });
    await finish(up.id);
    store.muxStatus = 'ready';
    await post('teacher', `${A}/materials/${up.id}/check`);
    await patch('teacher', `${A}/materials/${up.id}`, { published: true });

    const ok = await get('asha', `${A}/materials/${up.id}/open`);
    expect(ok.body).toMatchObject({ kind: 'video', playbackId: 'play-final', token: 'token-for-play-final', startAt: 0 });
    for (const who of ['pending', 'binod', 'outsider'] as const) {
      const res = await get(who, `${A}/materials/${up.id}/open`);
      expect(res.status, who).toBe(403);
      expect(JSON.stringify(res.body)).not.toContain('play-final');
    }
    expect((await request(app).get(`${A}/materials/${up.id}/open`)).status).toBe(401);
  });
});

describe('Mux playback token', () => {
  it('is signed with the academy key, for one video, and lasts an hour', async () => {
    const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    Object.assign(process.env, {
      MUX_PLAYBACK_SIGNING_KEY: 'key-123',
      MUX_PLAYBACK_SIGNING_PRIVATE_KEY: Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' }) as string).toString('base64'),
    });
    const real: any = await vi.importActual('../../server/utils/storage');
    const token = real.playbackToken('abc123');
    const decoded: any = jwt.verify(token, publicKey.export({ type: 'spki', format: 'pem' }) as string, { algorithms: ['RS256'] });
    expect(decoded).toMatchObject({ sub: 'abc123', aud: 'v', kid: 'key-123' });
    expect(decoded.exp - Math.floor(Date.now() / 1000)).toBeLessThanOrEqual(3600);
    expect(decoded.exp - Math.floor(Date.now() / 1000)).toBeGreaterThan(3500);
    delete process.env.MUX_PLAYBACK_SIGNING_KEY;
    expect(() => real.playbackToken('abc123')).toThrow();
  });
});

describe('what learners see', () => {
  it('is published, ready items only, in the order staff set', async () => {
    const first = await readyFile('first.pdf');
    const second = await readyFile('second.pdf');
    const draft = await readyFile('draft.pdf');
    const unfinished = await uploadFile('half.pdf');
    for (const id of [first.id, second.id]) await patch('teacher', `${A}/materials/${id}`, { published: true });

    const seen = await titlesSeenBy('asha');
    expect(seen).toEqual(expect.arrayContaining([first.id, second.id]));
    expect(seen).not.toContain(draft.id);
    expect(seen).not.toContain(unfinished.id);
    expect(seen.indexOf(first.id)).toBeLessThan(seen.indexOf(second.id));

    await patch('teacher', `${A}/materials/${second.id}`, { move: 'up' });
    const moved = await titlesSeenBy('asha');
    expect(moved.indexOf(second.id)).toBeLessThan(moved.indexOf(first.id));
  });

  it('never include a hidden item, and hiding is how an item is removed', async () => {
    const up = await readyFile('hide-me.pdf');
    await patch('teacher', `${A}/materials/${up.id}`, { published: true });
    expect(await titlesSeenBy('asha')).toContain(up.id);

    expect((await patch('teacher', `${A}/materials/${up.id}`, { published: false })).status).toBe(200);
    expect(await titlesSeenBy('asha')).not.toContain(up.id);
    expect((await get('asha', `${A}/materials/${up.id}/open`)).status).toBe(404);
    // Nothing is deleted
    expect(db.prepare('SELECT status, published FROM materials WHERE id = ?').get(up.id)).toMatchObject({ status: 'ready', published: 0 });
    expect(store.objects.has(up.key)).toBe(true);
  });

  it('are not shown to people without access to the course', async () => {
    const up = await readyFile('private.pdf');
    await patch('teacher', `${A}/materials/${up.id}`, { published: true });
    expect(JSON.stringify(await classroom('binod', B))).not.toContain('private.pdf');
    expect((await get('binod', `${A}/classroom`)).status).toBe(403);
    expect((await get('outsider', `${A}/classroom`)).status).toBe(403);
  });
});

describe('opening a file', () => {
  it('gives an enrolled learner a short-lived link, in the browser for a PDF and as a download otherwise', async () => {
    const pdf = await readyFile('guide.pdf');
    const doc = await readyFile('notes.docx');
    for (const id of [pdf.id, doc.id]) await patch('teacher', `${A}/materials/${id}`, { published: true });

    const a = await get('asha', `${A}/materials/${pdf.id}/open`);
    expect(a.body).toMatchObject({ kind: 'file', expiresInSeconds: 600 });
    expect(a.body.url).toContain(`${pdf.key}?inline=1`);
    expect((await get('asha', `${A}/materials/${doc.id}/open`)).body.url).toContain('inline=0');
    expect((await get('asha', `${A}/materials/${pdf.id}/open?download=1`)).body.url).toContain('inline=0');
  });

  it('is refused for people who have not paid, other courses’ learners and outsiders, with no link given away', async () => {
    const up = await readyFile('secret.pdf');
    await patch('teacher', `${A}/materials/${up.id}`, { published: true });
    for (const who of ['pending', 'binod', 'outsider', 'other'] as const) {
      const res = await get(who, `${A}/materials/${up.id}/open`);
      expect(res.status, who).toBe(403);
      expect(JSON.stringify(res.body)).not.toContain('r2.test');
    }
  });

  it('cannot be reached through another course’s id', async () => {
    const up = await readyFile('cross.pdf');
    await patch('teacher', `${A}/materials/${up.id}`, { published: true });
    // Binod is a real learner of course B: asking B for course A's item finds nothing
    const res = await get('binod', `${B}/materials/${up.id}/open`);
    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toContain('r2.test');
  });

  it('lets course staff open an unpublished item to check it, but not other instructors', async () => {
    const up = await readyFile('staff.pdf');
    expect((await get('teacher', `${A}/materials/${up.id}/open`)).status).toBe(200);
    expect((await get('admin', `${A}/materials/${up.id}/open`)).status).toBe(200);
    expect((await get('other', `${A}/materials/${up.id}/open`)).status).toBe(403);
  });

  it('says so when storage is not set up', async () => {
    const up = await readyFile('later.pdf');
    await patch('teacher', `${A}/materials/${up.id}`, { published: true });
    store.notSetUp = true;
    expect((await get('asha', `${A}/materials/${up.id}/open`)).status).toBe(503);
  });
});

describe('links, including Google Drive', () => {
  it('are added hidden, named for their source, and shown after publishing', async () => {
    const res = await post('teacher', `${A}/lessons/${lessonA}/materials/link`, { title: 'Reading list', url: 'https://drive.google.com/file/d/1abc/view', linkType: 'document' });
    expect(res.status).toBe(201);
    expect(db.prepare('SELECT provider, published FROM materials WHERE id = ?').get(res.body.id)).toMatchObject({ provider: 'google_drive', published: 0 });
    expect(await titlesSeenBy('asha')).not.toContain(res.body.id);

    await patch('teacher', `${A}/materials/${res.body.id}`, { published: true });
    const seen = (await classroom('asha')).modules[0].materials.find((m: any) => m.id === res.body.id);
    expect(seen).toMatchObject({ kind: 'link', title: 'Reading list', provider: 'Google Drive' });
    expect(JSON.stringify(seen)).not.toContain('drive.google.com'); // the address comes only when it is opened
    expect((await get('asha', `${A}/materials/${res.body.id}/open`)).body).toMatchObject({ kind: 'link', url: 'https://drive.google.com/file/d/1abc/view', provider: 'Google Drive' });
    expect((await get('binod', `${A}/materials/${res.body.id}/open`)).status).toBe(403);
  });

  it('must start with https and be added by course staff', async () => {
    const link = { title: 'x', url: 'https://example.org/x', linkType: 'other' };
    expect((await post('teacher', `${A}/lessons/${lessonA}/materials/link`, { ...link, url: 'http://example.org/x' })).status).toBe(400);
    expect((await post('teacher', `${A}/lessons/${lessonA}/materials/link`, { ...link, url: 'javascript:alert(1)' })).status).toBe(400);
    for (const who of ['asha', 'other', 'outsider'] as const) expect((await post(who, `${A}/lessons/${lessonA}/materials/link`, link)).status, who).toBe(403);
  });
});

describe('earlier links and uploads', () => {
  it('join the list once, stay visible, and are hidden (not deleted) when removed the old way', async () => {
    const old = db.prepare("INSERT INTO lesson_resources (lesson_id, kind, title, url, created_by, created_at) VALUES (?, 'slides', 'Old deck', 'https://docs.google.com/presentation/d/9/edit', 'x', datetime('now'))").run(lessonA2).lastInsertRowid;
    db.prepare("UPDATE lessons SET document_key = 'lessons/9/documents/1-old.pdf' WHERE id = ?").run(lessonA2);
    setupLearningSchema(db);
    setupLearningSchema(db); // running it twice adds nothing more

    const rows = db.prepare("SELECT * FROM materials WHERE lesson_id = ?").all(lessonA2) as any[];
    expect(rows.filter((r) => r.legacy === `resource:${old}`)).toHaveLength(1);
    expect(rows.filter((r) => r.legacy === `document:${lessonA2}`)).toHaveLength(1);
    expect(rows.every((r) => r.published === 1)).toBe(true);

    const seen = (await classroom('asha')).modules[1].materials;
    expect(seen.map((m: any) => m.title)).toEqual(expect.arrayContaining(['Old deck', 'Lesson document']));
    expect(seen.find((m: any) => m.title === 'Old deck').provider).toBe('Google Drive');

    expect((await request(app).delete(`${A}/resources/${old}`).set(as('teacher'))).status).toBe(200);
    expect(db.prepare('SELECT published FROM materials WHERE legacy = ?').get(`resource:${old}`)).toMatchObject({ published: 0 });
  });

  it('are mirrored when added the old way', async () => {
    const res = await post('teacher', `${A}/lessons/${lessonA2}/resources`, { kind: 'video', title: 'Recorded talk', url: 'https://youtu.be/abc' });
    expect(res.status).toBe(201);
    expect(db.prepare('SELECT published, provider FROM materials WHERE legacy = ?').get(`resource:${res.body.id}`)).toMatchObject({ published: 1, provider: 'youtube' });
  });
});

describe('where a learner stopped', () => {
  it('is remembered for each learner and given back when the video opens', async () => {
    const up = await uploadFile('Talk.mp4', { kind: 'video', size: 1000 });
    await finish(up.id);
    store.muxStatus = 'ready';
    await post('teacher', `${A}/materials/${up.id}/check`);
    await patch('teacher', `${A}/materials/${up.id}`, { published: true });

    expect((await put('asha', `${A}/materials/${up.id}/progress`, { seconds: 61.4 })).status).toBe(200);
    expect((await get('asha', `${A}/materials/${up.id}/open`)).body.startAt).toBe(61);
    const seen = (await classroom('asha')).modules[0].materials.find((m: any) => m.id === up.id);
    expect(seen).toMatchObject({ seconds: 61, done: false });

    await put('asha', `${A}/materials/${up.id}/progress`, { seconds: 90, done: true });
    await put('asha', `${A}/materials/${up.id}/progress`, { seconds: 10 }); // finishing is not undone
    expect((await classroom('asha')).modules[0].materials.find((m: any) => m.id === up.id)).toMatchObject({ seconds: 10, done: true });
  });

  it('is saved only for the right learner, for visible items, and not for staff looking around', async () => {
    const up = await readyFile('progress.pdf');
    expect((await put('asha', `${A}/materials/${up.id}/progress`, { seconds: 5 })).status).toBe(404); // not published yet
    await patch('teacher', `${A}/materials/${up.id}`, { published: true });
    expect((await put('binod', `${A}/materials/${up.id}/progress`, { seconds: 5 })).status).toBe(403);
    expect((await put('pending', `${A}/materials/${up.id}/progress`, { seconds: 5 })).status).toBe(403);
    expect((await put('asha', `${A}/materials/${up.id}/progress`, { seconds: -1 })).status).toBe(400);
    expect((await put('teacher', `${A}/materials/${up.id}/progress`, { seconds: 5 })).status).toBe(200);
    expect(db.prepare('SELECT COUNT(*) AS n FROM material_progress WHERE material_id = ? AND email = ?').get(up.id, people.teacher)).toMatchObject({ n: 0 });
    expect(db.prepare('SELECT COUNT(*) AS n FROM material_progress WHERE material_id = ? AND email = ?').get(up.id, people.binod)).toMatchObject({ n: 0 });
  });
});

describe('changes by staff', () => {
  it('rename, show, hide and move only for course staff, and are recorded', async () => {
    const up = await readyFile('log.pdf');
    for (const who of ['asha', 'other', 'outsider'] as const) {
      expect((await patch(who, `${A}/materials/${up.id}`, { published: true })).status, who).toBe(403);
    }
    expect((await patch('admin', `${B}/materials/${up.id}`, { published: true })).status).toBe(404);
    expect((await patch('teacher', `${A}/materials/${up.id}`, { title: 'Renamed', published: true })).status).toBe(200);
    expect((db.prepare('SELECT title FROM materials WHERE id = ?').get(up.id) as any).title).toBe('Renamed');

    const log = db.prepare("SELECT action FROM change_log WHERE actor = ? AND subject = 'mat-a' ORDER BY id").all(people.teacher) as any[];
    const actions = log.map((l) => l.action);
    expect(actions).toEqual(expect.arrayContaining(['Started a material upload', 'Finished a material upload', 'Changed a material']));
  });

  it('keep the video check and the failed report for course staff only', async () => {
    const up = await uploadFile('Talk.mp4', { kind: 'video', size: 1000 });
    await finish(up.id);
    for (const who of ['asha', 'other', 'outsider'] as const) {
      expect((await post(who, `${A}/materials/${up.id}/check`)).status, who).toBe(403);
    }
  });

  it('are listed with their status on the manage screen', async () => {
    const up = await uploadFile('Talk.mp4', { kind: 'video', size: 1000 });
    await finish(up.id);
    const res = await get('teacher', `${A}/manage`);
    const item = res.body.modules[0].materials.find((m: any) => m.id === up.id);
    expect(item).toMatchObject({ kind: 'video', status: 'processing', published: false });
    expect((await get('asha', `${A}/manage`)).status).toBe(403);
  });
});
