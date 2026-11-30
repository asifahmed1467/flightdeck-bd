/**
 * Database sessions: the cookie holds a random token, the database only its SHA-256 hash, so
 * sessions can be revoked and a leaked table cannot be replayed.
 */
import { createHash, randomBytes } from 'node:crypto';

import { and, eq, gt, lte } from 'drizzle-orm';

import { SESSION_COOKIE, type User } from '../../contracts/auth';
import { sessions, users } from '../db/schema';
import type { Database } from '../db/types';
import { AppError } from '../errors';

export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

const hashToken = (token: string) => createHash('sha256').update(token).digest('base64url');
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export function readSessionToken(req: Request): string | null {
  for (const part of req.headers.get('cookie')?.split(';') ?? []) {
    const [name, value] = part.trim().split('=');
    if (name === SESSION_COOKIE && value && TOKEN.test(value)) return value;
  }
  return null;
}

function cookie(value: string, maxAge: number): string {
  // Secure everywhere except `next dev` over plain http.
  const secure = process.env.NODE_ENV === 'development' ? '' : '; Secure';
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export const sessionCookie = (token: string) => cookie(token, SESSION_TTL_SECONDS);
export const clearedSessionCookie = () => cookie('', 0);

export type UserRow = typeof users.$inferSelect;

/** Public view of a user row (never includes the password hash). */
export function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    nameEn: row.nameEn,
    nameBn: row.nameBn,
    phone: row.phone,
    locale: row.locale,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Creates a session and returns the cookie token. Also clears the user's expired sessions. */
export async function createSession(db: Database, userId: string, now = new Date()): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  await db.delete(sessions).where(and(eq(sessions.userId, userId), lte(sessions.expiresAt, now)));
  await db.insert(sessions).values({
    tokenHash: hashToken(token),
    userId,
    expiresAt: new Date(now.getTime() + SESSION_TTL_SECONDS * 1000),
  });
  return token;
}

export async function findSessionUser(
  db: Database,
  token: string,
  now = new Date(),
): Promise<UserRow | null> {
  const [row] = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, now)));
  return row?.user ?? null;
}

/** Returns the id of the user whose session was removed, if there was one. */
export async function deleteSession(db: Database, token: string): Promise<string | null> {
  const [row] = await db
    .delete(sessions)
    .where(eq(sessions.tokenHash, hashToken(token)))
    .returning({ userId: sessions.userId });
  return row?.userId ?? null;
}

/** The signed-in user of a request, or null. Without a cookie the database is not touched. */
export async function sessionUser(db: () => Database, req: Request, now?: Date): Promise<UserRow | null> {
  const token = readSessionToken(req);
  return token ? findSessionUser(db(), token, now) : null;
}

export async function requireUser(db: () => Database, req: Request, now?: Date): Promise<UserRow> {
  const user = await sessionUser(db, req, now);
  if (!user) throw new AppError('UNAUTHORIZED');
  return user;
}
