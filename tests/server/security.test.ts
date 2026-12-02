import { describe, it, expect, afterEach, vi } from 'vitest';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';

const ENV = { ...process.env };
afterEach(() => {
  process.env = { ...ENV };
  vi.restoreAllMocks();
  vi.resetModules();
});

const load = () => import('../../server/config/security');

describe('getJwtSecret', () => {
  it('refuses to run in production without JWT_SECRET', async () => {
    process.env.NODE_ENV = 'production';
    delete process.env.JWT_SECRET;
    const { getJwtSecret } = await load();
    expect(() => getJwtSecret()).toThrow(/JWT_SECRET/);
  });

  it('refuses a short secret in production', async () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'short';
    const { getJwtSecret } = await load();
    expect(() => getJwtSecret()).toThrow(/32 characters/);
  });

  it('uses a random secret in development instead of a hard-coded one', async () => {
    process.env.NODE_ENV = 'development';
    delete process.env.JWT_SECRET;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const a = (await load()).getJwtSecret();
    vi.resetModules();
    const b = (await load()).getJwtSecret();
    expect(a).not.toBe(b);
    expect(a).not.toContain('mountech');
  });
});

describe('devAuthShortcutsEnabled', () => {
  it('is never on in production', async () => {
    process.env.NODE_ENV = 'production';
    process.env.ENABLE_DEV_AUTH_SHORTCUTS = 'true';
    expect((await load()).devAuthShortcutsEnabled()).toBe(false);
  });

  it('is off by default in development', async () => {
    process.env.NODE_ENV = 'development';
    delete process.env.ENABLE_DEV_AUTH_SHORTCUTS;
    expect((await load()).devAuthShortcutsEnabled()).toBe(false);
  });
});

describe('getBootstrapRole', () => {
  it('reads roles from ADMIN_EMAILS / INSTRUCTOR_EMAILS', async () => {
    process.env.ADMIN_EMAILS = 'Boss@Example.com, other@example.com';
    process.env.INSTRUCTOR_EMAILS = 'teach@example.com';
    const { getBootstrapRole } = await load();
    expect(getBootstrapRole(' boss@example.com ')).toBe('admin');
    expect(getBootstrapRole('teach@example.com')).toBe('instructor');
    expect(getBootstrapRole('admin@mountech.academy')).toBeNull();
  });
});

describe('safeEqual', () => {
  it('compares secrets safely', async () => {
    const { safeEqual } = await load();
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
    expect(safeEqual(undefined, undefined)).toBe(false);
    expect(safeEqual('', '')).toBe(false);
    expect(safeEqual(['abc'], 'abc')).toBe(false);
  });
});

describe('verifyFirebaseIdToken', () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const sign = (claims: object, opts: jwt.SignOptions = {}) =>
    jwt.sign({ sub: 'uid-1', ...claims }, privateKey, {
      algorithm: 'RS256',
      keyid: 'key-1',
      audience: 'mountech-test',
      issuer: 'https://securetoken.google.com/mountech-test',
      expiresIn: '5m',
      ...opts,
    });

  const mockCerts = () =>
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ 'key-1': pem }), { headers: { 'cache-control': 'max-age=60' } })
    );

  it('accepts a valid token and returns the verified email', async () => {
    mockCerts();
    const { verifyFirebaseIdToken } = await load();
    const user = await verifyFirebaseIdToken(sign({ email: 'Ana@Example.com', email_verified: true, name: 'Ana' }));
    expect(user).toEqual({ email: 'ana@example.com', name: 'Ana', emailVerified: true });
  });

  it('rejects a token issued for another Firebase project', async () => {
    mockCerts();
    const { verifyFirebaseIdToken } = await load();
    await expect(verifyFirebaseIdToken(sign({ email: 'a@b.com' }, { audience: 'other-project' }))).rejects.toThrow();
  });

  it('rejects an expired token', async () => {
    mockCerts();
    const { verifyFirebaseIdToken } = await load();
    await expect(verifyFirebaseIdToken(sign({ email: 'a@b.com' }, { expiresIn: -10 }))).rejects.toThrow();
  });

  it('rejects a token signed by an unknown key', async () => {
    mockCerts();
    const { verifyFirebaseIdToken } = await load();
    await expect(verifyFirebaseIdToken(sign({ email: 'a@b.com' }, { keyid: 'evil' }))).rejects.toThrow(/unknown key/);
  });
});
