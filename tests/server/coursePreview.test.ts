import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';

// What a shared course link looks like in a chat app or on LinkedIn (crawlers do not run the page's scripts)
const ID = 'deep-learning-computer-vision';
const WHATSAPP = 'WhatsApp/2.23.20 A';

beforeAll(async () => {
  await request(app).get('/api/public/courses');
  db.prepare("UPDATE courses SET is_locked = 0 WHERE id = ?").run(ID);
});

describe('course link preview', () => {
  it('gives a chat crawler the course title, description and fee', async () => {
    const res = await request(app).get(`/courses/${ID}`).set('User-Agent', WHATSAPP);
    expect(res.status).toBe(200);
    expect(res.text).toContain('Deep Learning &#38; Computer Vision | Mountech Academy</title>');
    expect(res.text).toContain('finishing with a flood detection model on Nepal satellite imagery. 40 hours · NPR 8,000 / USD 80');
    expect(res.text).toContain(`/courses/${ID}`);
  });

  it('leaves people alone: only crawlers are answered here', async () => {
    const res = await request(app).get(`/courses/${ID}`).set('User-Agent', 'Mozilla/5.0 Chrome/120');
    expect(res.text).not.toContain('og:title');
  });

  it('does not preview a hidden or unknown course', async () => {
    db.prepare("UPDATE courses SET is_locked = 1 WHERE id = ?").run(ID);
    const hidden = await request(app).get(`/courses/${ID}`).set('User-Agent', WHATSAPP);
    expect(hidden.text).not.toContain('og:title');
    db.prepare("UPDATE courses SET is_locked = 0 WHERE id = ?").run(ID);
    const unknown = await request(app).get('/courses/not-a-course').set('User-Agent', WHATSAPP);
    expect(unknown.text).not.toContain('og:title');
  });
});
