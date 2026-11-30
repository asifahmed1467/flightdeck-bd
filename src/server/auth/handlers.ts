/** Auth route handlers (contract: src/contracts/auth.ts). Dependencies are injected for tests. */
import { eq } from 'drizzle-orm';

import { LoginRequestSchema, SignupRequestSchema, type User } from '../../contracts/auth';
import { audit } from '../audit';
import { users } from '../db/schema';
import type { Database } from '../db/types';
import { AppError } from '../errors';
import { readJson } from '../request';
import { clientIp, enforceRateLimit, type RateLimitStore, type RateRule } from '../security/rate-limit';
import { softLimiter } from '../security/soft-limit';
import { withApi } from '../with-api';
import { hashPassword, verifyPassword } from './password';
import {
  clearedSessionCookie,
  createSession,
  deleteSession,
  findSessionUser,
  readSessionToken,
  sessionCookie,
  toUser,
} from './session';

export const RATE_RULES = {
  /** PLAN.md §5: 5 login attempts a minute per account, with a wider cap per address. */
  loginEmail: { name: 'login-email', limit: 5, windowSeconds: 60 },
  loginIp: { name: 'login-ip', limit: 20, windowSeconds: 60 },
  // Many Bangladeshi mobile users share an address (carrier-grade NAT), hence not lower.
  signupIp: { name: 'signup-ip', limit: 10, windowSeconds: 600 },
  sessionIp: { name: 'session-ip', limit: 600, windowSeconds: 60 },
} as const satisfies Record<string, RateRule>;

/** Hidden form field that people leave empty and form-filling bots do not. */
export const HONEYPOT_FIELD = 'website';

export type AuthDeps = { db: () => Database; rateLimit: RateLimitStore };

const NO_STORE = { 'cache-control': 'no-store' };

function authResponse(user: User, token: string, status: number): Response {
  return Response.json({ user }, { status, headers: { ...NO_STORE, 'set-cookie': sessionCookie(token) } });
}

/** Signs the user in, replacing whatever session the browser already had. */
async function startSession(db: Database, req: Request, userId: string): Promise<string> {
  const previous = readSessionToken(req);
  if (previous) await deleteSession(db, previous);
  return createSession(db, userId);
}

function isTrapped(body: unknown): boolean {
  if (typeof body !== 'object' || body === null) return false;
  const value = (body as Record<string, unknown>)[HONEYPOT_FIELD];
  return value !== undefined && value !== '';
}

export function createAuthHandlers(deps: AuthDeps) {
  // Signing out and "who am I" keep working if the limiter is unreachable.
  const softLimit = softLimiter(deps.rateLimit);

  return {
    signup: withApi(async (req) => {
      await enforceRateLimit(deps.rateLimit, RATE_RULES.signupIp, clientIp(req));
      const body = await readJson(req);
      if (isTrapped(body)) throw new AppError('FORBIDDEN');
      const { password, ...input } = SignupRequestSchema.parse(body);
      const passwordHash = await hashPassword(password);
      const db = deps.db();
      const { row, token } = await db.transaction(async (tx) => {
        const [created] = await tx
          .insert(users)
          .values({ ...input, passwordHash })
          .onConflictDoNothing({ target: users.email })
          .returning();
        if (!created) throw new AppError('EMAIL_TAKEN');
        await audit(tx, {
          actor: `user:${created.id}`,
          action: 'auth.signup',
          entity: 'user',
          entityId: created.id,
        });
        return { row: created, token: await startSession(tx, req, created.id) };
      });
      return authResponse(toUser(row), token, 201);
    }),

    login: withApi(async (req) => {
      await enforceRateLimit(deps.rateLimit, RATE_RULES.loginIp, clientIp(req));
      const { email, password } = LoginRequestSchema.parse(await readJson(req));
      await enforceRateLimit(deps.rateLimit, RATE_RULES.loginEmail, email);
      const db = deps.db();
      const [row] = await db.select().from(users).where(eq(users.email, email));
      const valid = await verifyPassword(row?.passwordHash, password);
      if (!row || !valid) {
        await audit(db, {
          actor: 'anonymous',
          action: 'auth.login_failed',
          entity: 'user',
          entityId: row?.id ?? null,
        });
        throw new AppError('INVALID_CREDENTIALS');
      }
      const token = await startSession(db, req, row.id);
      await audit(db, { actor: `user:${row.id}`, action: 'auth.login', entity: 'user', entityId: row.id });
      return authResponse(toUser(row), token, 200);
    }),

    logout: withApi(async (req) => {
      const token = readSessionToken(req);
      if (token) {
        await softLimit(RATE_RULES.sessionIp, clientIp(req));
        const db = deps.db();
        const userId = await deleteSession(db, token);
        if (userId) {
          await audit(db, {
            actor: `user:${userId}`,
            action: 'auth.logout',
            entity: 'user',
            entityId: userId,
          });
        }
      }
      return new Response(null, {
        status: 204,
        headers: { ...NO_STORE, 'set-cookie': clearedSessionCookie() },
      });
    }),

    /** Never 401. Without a session cookie it does not touch the database at all. */
    me: withApi(async (req) => {
      const token = readSessionToken(req);
      if (token) await softLimit(RATE_RULES.sessionIp, clientIp(req));
      const row = token ? await findSessionUser(deps.db(), token) : null;
      return Response.json({ user: row ? toUser(row) : null }, { headers: NO_STORE });
    }),
  };
}
