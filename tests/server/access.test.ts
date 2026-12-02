import { describe, it, expect, afterEach } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import { createToken } from '../../server/middlewares/auth';

const studentToken = () => createToken({ email: 'student@example.com', name: 'Student' });
const adminToken = () => createToken({ email: 'admin@mountech.academy', name: 'Admin' });

describe('role-based access', () => {
  it('keeps admin routes away from students', async () => {
    const res = await request(app).get('/api/admin/users').set('Authorization', `Bearer ${studentToken()}`);
    expect(res.status).toBe(403);
  });

  it('lets admins in', async () => {
    const res = await request(app).get('/api/admin/users').set('Authorization', `Bearer ${adminToken()}`);
    expect(res.status).toBe(200);
  });

  it('serves the public course catalog', async () => {
    const res = await request(app).get('/api/courses');
    expect(res.status).toBe(200);
  });
});

describe('developer diagnostics', () => {
  const original = process.env.DEV_API_KEY;
  afterEach(() => { process.env.DEV_API_KEY = original; });

  it('is disabled when DEV_API_KEY is not set', async () => {
    delete process.env.DEV_API_KEY;
    const res = await request(app).get('/api/developer/logs').set('x-mountech-dev-key', '');
    expect(res.status).toBe(403);
  });

  it('no longer accepts the old published default key', async () => {
    process.env.DEV_API_KEY = 'mountech-dev-default-key-2564';
    const res = await request(app).get('/api/developer/logs').set('x-mountech-dev-key', 'mountech-dev-default-key-2564');
    expect(res.status).toBe(403);
  });

  it('accepts a strong configured key', async () => {
    process.env.DEV_API_KEY = 'a-long-random-dev-key-for-tests-0123456789';
    const wrong = await request(app).get('/api/developer/logs').set('x-mountech-dev-key', 'guess');
    const right = await request(app).get('/api/developer/logs').set('x-mountech-dev-key', process.env.DEV_API_KEY);
    expect(wrong.status).toBe(403);
    expect(right.status).toBe(200);
  });
});

describe('GitLab webhook', () => {
  it('rejects requests when no secret is configured', async () => {
    delete process.env.GITLAB_WEBHOOK_SECRET;
    const res = await request(app).post('/api/gitlab/webhook').send({});
    expect(res.status).toBe(403);
  });
});
