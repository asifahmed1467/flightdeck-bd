/** The auth routes against a real schema (PGlite) and an in-memory rate-limit store. */
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthResponseSchema, MeResponseSchema, SESSION_COOKIE } from '../../contracts/auth';
import { ErrorEnvelopeSchema, ValidationDetailsSchema, type ErrorCode } from '../../contracts/errors';
import { auditLogs, sessions, users } from '../db/schema';
import { createTestDb } from '../db/testing';
import type { RateLimitStore } from '../security/rate-limit';
import { createAuthHandlers, RATE_RULES } from './handlers';

const ORIGIN = 'https://nokshi.test';
const signup = { email: 'Rafi@Example.com', password: 'long-enough-1', nameEn: 'Rafi Ahmed' };
const login = { email: 'rafi@example.com', password: 'long-enough-1' };

let test: Awaited<ReturnType<typeof createTestDb>>;
const hits = new Map<string, number>();
const rateLimit: RateLimitStore = {
  hit(key, windowSeconds) {
    const count = (hits.get(key) ?? 0) + 1;
    hits.set(key, count);
    return Promise.resolve({ count, resetInSeconds: windowSeconds });
  },
};
const api = () => createAuthHandlers({ db: () => test.db, rateLimit });

beforeAll(async () => {
  test = await createTestDb();
}, 60_000);
afterAll(() => test.close());
beforeEach(async () => {
  hits.clear();
  await test.db.delete(users);
  await test.db.delete(auditLogs);
});

type Init = { body?: unknown; cookie?: string; headers?: Record<string, string>; method?: string };

function request(path: string, { body, cookie, headers = {}, method = 'POST' }: Init = {}) {
  return new Request(`${ORIGIN}/api/auth/${path}`, {
    method,
    headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}), ...headers },
    ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  });
}

const cookieOf = (res: Response) => res.headers.get('set-cookie')?.split(';')[0] ?? '';
const doSignup = (body: unknown = signup, init: Init = {}) =>
  api().signup(request('signup', { ...init, body }), {});
const doLogin = (body: unknown = login, init: Init = {}) =>
  api().login(request('login', { ...init, body }), {});

async function me(cookie?: string) {
  const res = await api().me(request('me', { method: 'GET', ...(cookie ? { cookie } : {}) }), {});
  expect(res.status).toBe(200);
  return MeResponseSchema.parse(await res.json()).user;
}

async function expectError(res: Response, code: ErrorCode, status: number) {
  const { error } = ErrorEnvelopeSchema.parse(await res.json());
  expect([error.code, res.status]).toEqual([code, status]);
  expect(res.headers.get('set-cookie')).toBeNull();
  return error;
}

describe('signup', () => {
  it('creates a user with an Argon2id hash and a secure httpOnly session cookie', async () => {
    const res = await doSignup();
    expect(res.status).toBe(201);
    const { user } = AuthResponseSchema.parse(await res.json());
    expect(user.email).toBe('rafi@example.com');

    const setCookie = res.headers.get('set-cookie') ?? '';
    expect(setCookie).toContain(`${SESSION_COOKIE}=`);
    for (const flag of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/', 'Max-Age=']) {
      expect(setCookie).toContain(flag);
    }

    const [row] = await test.db.select().from(users);
    expect(row?.passwordHash).toMatch(/^\$argon2id\$/);
    const [session] = await test.db.select().from(sessions);
    expect(cookieOf(res)).not.toContain(session?.tokenHash);
    expect((await me(cookieOf(res)))?.id).toBe(user.id);
  });

  it('rejects a duplicate email in any letter case', async () => {
    await doSignup();
    await expectError(await doSignup({ ...signup, email: 'RAFI@example.com' }), 'EMAIL_TAKEN', 409);
    expect(await test.db.$count(users)).toBe(1);
  });

  it('returns stable validation issues, also for a body that is not JSON', async () => {
    const error = await expectError(
      await doSignup({ email: 'x', password: 'short', nameEn: '' }),
      'VALIDATION',
      400,
    );
    expect(ValidationDetailsSchema.parse(error.details).issues.map((i) => i.rule)).toContain(
      'auth.password.tooShort',
    );
    await expectError(await doSignup('{nope'), 'VALIDATION', 400);
  });

  it('rejects a bot that fills the hidden field', async () => {
    await expectError(await doSignup({ ...signup, website: 'spam.example' }), 'FORBIDDEN', 403);
    expect(await test.db.$count(users)).toBe(0);
  });

  it('rate limits per address', async () => {
    for (let i = 0; i < RATE_RULES.signupIp.limit; i += 1) await doSignup({});
    const res = await doSignup();
    expect(res.headers.get('retry-after')).toBe(String(RATE_RULES.signupIp.windowSeconds));
    await expectError(res, 'RATE_LIMITED', 429);
    expect((await doSignup(signup, { headers: { 'x-forwarded-for': '203.0.113.9' } })).status).toBe(201);
  });
});

describe('login, me and logout', () => {
  it('logs in, rotates the old session, and logout revokes it', async () => {
    const first = cookieOf(await doSignup());
    const res = await doLogin(login, { cookie: first });
    expect(res.status).toBe(200);
    const second = cookieOf(res);
    expect(await me(first)).toBeNull();
    expect(await me(second)).not.toBeNull();

    const out = await api().logout(request('logout', { cookie: second }), {});
    expect(out.status).toBe(204);
    expect(out.headers.get('set-cookie')).toContain('Max-Age=0');
    expect(await me(second)).toBeNull();
    expect((await api().logout(request('logout'), {})).status).toBe(204);
  });

  it('answers unknown email and wrong password identically', async () => {
    await doSignup();
    const wrong = await expectError(
      await doLogin({ ...login, password: 'wrong' }),
      'INVALID_CREDENTIALS',
      401,
    );
    const unknown = await expectError(
      await doLogin({ ...login, email: 'nobody@example.com' }),
      'INVALID_CREDENTIALS',
      401,
    );
    expect(unknown.message).toBe(wrong.message);
  });

  it('limits login attempts per account, even from changing addresses', async () => {
    await doSignup();
    for (let i = 0; i < RATE_RULES.loginEmail.limit; i += 1) {
      await doLogin({ ...login, password: 'wrong' }, { headers: { 'x-forwarded-for': `203.0.113.${i}` } });
    }
    await expectError(await doLogin(), 'RATE_LIMITED', 429);
  });

  it('ignores expired, forged and missing sessions', async () => {
    const cookie = cookieOf(await doSignup());
    await test.db.update(sessions).set({ expiresAt: new Date(0) });
    expect(await me(cookie)).toBeNull();
    expect(await me(`${SESSION_COOKIE}=${'a'.repeat(43)}`)).toBeNull();
    expect(await me()).toBeNull();
  });

  it('writes an audit trail without personal data or secrets', async () => {
    const cookie = cookieOf(await doSignup());
    await doLogin({ ...login, password: 'wrong' });
    const next = cookieOf(await doLogin(login, { cookie }));
    await api().logout(request('logout', { cookie: next }), {});
    const rows = await test.db.select().from(auditLogs).orderBy(auditLogs.id);
    expect(rows.map((r) => r.action)).toEqual([
      'auth.signup',
      'auth.login_failed',
      'auth.login',
      'auth.logout',
    ]);
    const text = JSON.stringify(rows).toLowerCase();
    for (const secret of ['rafi@', 'long-enough', 'argon2']) expect(text).not.toContain(secret);
    const [user] = await test.db.select().from(users).where(eq(users.email, login.email));
    expect(rows[0]?.entityId).toBe(user?.id);
  });
});

describe('protection', () => {
  it.each<[string, Record<string, string>]>([
    ['another origin', { origin: 'https://evil.example' }],
    ['a null origin', { origin: 'null' }],
    ['a cross-site fetch', { 'sec-fetch-site': 'cross-site' }],
  ])('blocks mutations from %s', async (_name, headers) => {
    await expectError(await doSignup(signup, { headers }), 'FORBIDDEN', 403);
    await expectError(await doLogin(login, { headers }), 'FORBIDDEN', 403);
    await expectError(await api().logout(request('logout', { headers }), {}), 'FORBIDDEN', 403);
  });

  it('blocks a mutation without an Origin header', async () => {
    const req = new Request(`${ORIGIN}/api/auth/logout`, { method: 'POST' });
    await expectError(await api().logout(req, {}), 'FORBIDDEN', 403);
  });

  it('fails closed with 503 when the rate limiter or database is unavailable', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const broken = createAuthHandlers({
      db: () => test.db,
      rateLimit: { hit: () => Promise.reject(new Error('redis down')) },
    });
    await expectError(await broken.login(request('login', { body: login }), {}), 'UPSTREAM_UNAVAILABLE', 503);
    // The production wiring with no environment variables answers 503 and never crashes.
    const { authApi } = await import('.');
    await expectError(
      await authApi.signup(request('signup', { body: signup }), {}),
      'UPSTREAM_UNAVAILABLE',
      503,
    );
    expect(await (await authApi.me(request('me', { method: 'GET' }), {})).json()).toEqual({ user: null });
    log.mockRestore();
  });
});
