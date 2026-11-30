import { http } from 'msw';

import {
  AuthResponseSchema,
  LoginRequestSchema,
  MeResponseSchema,
  SignupRequestSchema,
} from '@/contracts/auth';

import { DEMO_USER, hashPassword, LOGIN_ATTEMPT_LIMIT, persist, RATE_LIMITED_EMAIL, state } from '../db';
import { currentUser, json, mock, MockError, noContent, readBody } from '../http';

const WINDOW_SECONDS = 60;

function checkRateLimit(email: string): void {
  if (email === RATE_LIMITED_EMAIL) {
    throw new MockError('RATE_LIMITED', { retryAfterSeconds: WINDOW_SECONDS });
  }
  const entry = state.loginFailures[email];
  const wait = entry ? Math.ceil((entry.resetAt - Date.now()) / 1000) : 0;
  if (entry && wait > 0 && entry.count >= LOGIN_ATTEMPT_LIMIT) {
    throw new MockError('RATE_LIMITED', { retryAfterSeconds: wait });
  }
}

function recordFailure(email: string): void {
  const now = Date.now();
  const entry = state.loginFailures[email];
  state.loginFailures[email] =
    entry && entry.resetAt > now
      ? { ...entry, count: entry.count + 1 }
      : { count: 1, resetAt: now + WINDOW_SECONDS * 1000 };
  persist();
}

export const authHandlers = [
  http.post(
    '*/api/auth/signup',
    mock(async ({ request }) => {
      const input = await readBody(request, SignupRequestSchema);
      checkRateLimit(input.email);
      if (state.users.some((u) => u.user.email === input.email)) throw new MockError('EMAIL_TAKEN');
      const user = {
        id: crypto.randomUUID(),
        email: input.email,
        nameEn: input.nameEn,
        nameBn: input.nameBn ?? null,
        phone: input.phone ?? null,
        locale: input.locale,
        createdAt: new Date().toISOString(),
      };
      state.users.push({ user, passwordHash: await hashPassword(input.password) });
      state.sessionUserId = user.id;
      persist();
      return json(AuthResponseSchema, { user }, 201);
    }),
  ),
  http.post(
    '*/api/auth/login',
    mock(async ({ request }) => {
      const { email, password } = await readBody(request, LoginRequestSchema);
      checkRateLimit(email);
      const found = state.users.find((u) => u.user.email === email);
      const expected = found && (found.passwordHash ?? (await hashPassword(DEMO_USER.password)));
      if (!found || expected !== (await hashPassword(password))) {
        recordFailure(email);
        throw new MockError('INVALID_CREDENTIALS');
      }
      state.loginFailures[email] = undefined;
      state.sessionUserId = found.user.id;
      persist();
      return json(AuthResponseSchema, { user: found.user });
    }),
  ),
  http.post(
    '*/api/auth/logout',
    mock(() => {
      state.sessionUserId = null;
      persist();
      return noContent();
    }),
  ),
  http.get(
    '*/api/auth/me',
    mock(() => json(MeResponseSchema, { user: currentUser()?.user ?? null })),
  ),
];
