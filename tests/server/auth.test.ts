import { describe, it, expect } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../server/app';
import db from '../../server/db/database';

const password = 'correct-horse-battery';

function verificationTokenFor(email: string): string {
  const row = db.prepare('SELECT verificationToken FROM users WHERE email = ?').get(email) as { verificationToken: string };
  return row.verificationToken;
}

describe('registration and email verification', () => {
  it('does not leak the verification link in the API response', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'ana@example.com', name: 'Ana', password });
    expect(res.status).toBe(201);
    expect(res.body.needsVerification).toBe(true);
    expect(res.body.verificationLink).toBeUndefined();
  });

  it('blocks login until the email is verified, without leaking the link', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'ana@example.com', password });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('unverified');
    expect(res.body.verificationLink).toBeNull();
  });

  it('does not leak the link on resend either', async () => {
    const res = await request(app).post('/api/auth/resend').send({ email: 'ana@example.com' });
    expect(res.status).toBe(200);
    expect(res.body.verificationLink).toBeUndefined();
  });

  it('logs in after following the emailed verification link', async () => {
    const verify = await request(app).get(`/api/auth/verify?token=${verificationTokenFor('ana@example.com')}`);
    expect(verify.status).toBe(200);

    const login = await request(app).post('/api/auth/login').send({ email: 'ana@example.com', password });
    expect(login.status).toBe(200);
    expect(login.body.user.role).toBe('student');

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${login.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('ana@example.com');
  });

  it('rejects a wrong password', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'ana@example.com', password: 'nope-nope' });
    expect(res.status).toBe(401);
  });

  it('does not auto-verify accounts registered with an admin email', async () => {
    const reg = await request(app).post('/api/auth/register').send({ email: 'admin@mountech.academy', name: 'Mallory', password });
    expect(reg.status).toBe(201);
    expect(reg.body.needsVerification).toBe(true);

    const login = await request(app).post('/api/auth/login').send({ email: 'admin@mountech.academy', password });
    expect(login.status).toBe(403);
  });

  it('validates input', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'not-an-email', name: 'A', password: '1' });
    expect(res.status).toBe(400);
  });
});

describe('password recovery', () => {
  it('no longer exposes the unauthenticated email-only reset endpoint', async () => {
    const res = await request(app).post('/api/auth/reset-password').send({ email: 'ana@example.com', newPassword: 'hijacked!' });
    expect(res.status).toBe(404);
  });

  it('never returns the reset token, and answers the same for unknown emails', async () => {
    const known = await request(app).post('/api/auth/forgot-password').send({ email: 'ana@example.com' });
    const unknown = await request(app).post('/api/auth/forgot-password').send({ email: 'ghost@example.com' });
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(known.body).toEqual(unknown.body);
    expect(known.body.token).toBeUndefined();
    expect(known.body.resetLink).toBeUndefined();
  });

  it('resets the password with the emailed token', async () => {
    const row = db.prepare('SELECT resetToken FROM users WHERE email = ?').get('ana@example.com') as { resetToken: string };
    const reset = await request(app).post('/api/auth/reset-password-with-token').send({ token: row.resetToken, newPassword: 'brand-new-pass' });
    expect(reset.status).toBe(200);

    const login = await request(app).post('/api/auth/login').send({ email: 'ana@example.com', password: 'brand-new-pass' });
    expect(login.status).toBe(200);
  });
});

describe('OAuth sign-in', () => {
  it('refuses to trust an email sent in the request body', async () => {
    const res = await request(app).post('/api/auth/oauth').send({ email: 'admin@mountech.academy', name: 'Eve', provider: 'Google' });
    expect(res.status).toBe(400);
    expect(res.body.token).toBeUndefined();
  });

  it('rejects a forged identity token', async () => {
    const forged = jwt.sign({ email: 'admin@mountech.academy', email_verified: true }, 'attacker-key', { header: { alg: 'HS256', kid: 'x' } });
    const res = await request(app).post('/api/auth/oauth').send({ idToken: forged, provider: 'Google' });
    expect(res.status).toBe(401);
  });
});

describe('session tokens', () => {
  it('requires a token', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
  });

  it('rejects tokens signed with the old hard-coded fallback secret', async () => {
    const token = jwt.sign({ email: 'admin@mountech.academy', name: 'Eve', role: 'admin' }, 'mountech_academy_secret_token_key_777');
    const res = await request(app).get('/api/admin/users').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it('rejects unsigned (alg: none) tokens', async () => {
    const token = jwt.sign({ email: 'admin@mountech.academy', name: 'Eve' }, '', { algorithm: 'none' });
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
  });
});
