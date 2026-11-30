/** Profile, preferences and saved passengers (contracts/profile.ts). */
import { and, asc, count, eq } from 'drizzle-orm';

import { IdSchema } from '../../contracts/common';
import {
  DEFAULT_PREFERENCES,
  MAX_SAVED_PASSENGERS,
  NUMERALS_COOKIE,
  type Preferences,
  PreferencesSchema,
  ProfileResponseSchema,
  SavedPassengerInputSchema,
  SavedPassengerSchema,
  SavedPassengersResponseSchema,
  UpdateProfileRequestSchema,
} from '../../contracts/profile';
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE } from '../../i18n/config';
import { audit } from '../audit';
import { requireUser, toUser, type UserRow } from '../auth/session';
import { maskDocument } from '../bookings/view';
import { onDb } from '../db/guard';
import { savedPassengers, users } from '../db/schema';
import type { Database } from '../db/types';
import { AppError } from '../errors';
import { readJson } from '../request';
import { encryptText } from '../security/crypto';
import { enforceRateLimit, type RateLimitStore, type RateRule } from '../security/rate-limit';
import { softLimiter } from '../security/soft-limit';
import { withApi } from '../with-api';

export const PROFILE_RATE_RULES = {
  read: { name: 'profile-read-user', limit: 120, windowSeconds: 60 },
  write: { name: 'profile-write-user', limit: 30, windowSeconds: 60 },
} as const satisfies Record<string, RateRule>;

export type ProfileDeps = {
  db: () => Database;
  rateLimit: RateLimitStore;
  documentKey: () => string;
  now?: () => Date;
};

export type PassengerContext = { params: Promise<{ id: string }> };

type DocumentInput = { type: 'NID' | 'PASSPORT' | 'BIRTH_CERT'; number: string } | null | undefined;

const NO_STORE = { 'cache-control': 'no-store' };

function reply(body: unknown, status = 200, headers = new Headers()): Response {
  headers.set('cache-control', 'no-store');
  return Response.json(body, { status, headers });
}

/** Stored preferences, falling back field by field to the defaults. */
function preferencesOf(row: UserRow): Preferences {
  const seat = PreferencesSchema.shape.seat.safeParse(row.prefs['seat']);
  const numerals = row.prefs['banglaNumerals'];
  return {
    seat: seat.success ? seat.data : DEFAULT_PREFERENCES.seat,
    banglaNumerals: typeof numerals === 'boolean' ? numerals : DEFAULT_PREFERENCES.banglaNumerals,
  };
}

const profileOf = (row: UserRow) =>
  ProfileResponseSchema.parse({ user: toUser(row), preferences: preferencesOf(row) });

/** Read by the server when rendering, so not HttpOnly. They hold no secrets. */
function preferenceCookie(name: string, value: string): string {
  const secure = process.env.NODE_ENV === 'development' ? '' : '; Secure';
  return `${name}=${value}; Path=/; SameSite=Lax; Max-Age=${LOCALE_COOKIE_MAX_AGE}${secure}`;
}

export function createProfileHandlers(deps: ProfileDeps) {
  const now = deps.now ?? (() => new Date());
  const softLimit = softLimiter(deps.rateLimit);

  async function reader(req: Request) {
    const user = await onDb(() => requireUser(deps.db, req, now()));
    await softLimit(PROFILE_RATE_RULES.read, user.id);
    return user;
  }

  async function writer(req: Request) {
    const user = await onDb(() => requireUser(deps.db, req, now()));
    await enforceRateLimit(deps.rateLimit, PROFILE_RATE_RULES.write, user.id);
    return user;
  }

  const toSaved = (row: typeof savedPassengers.$inferSelect) =>
    SavedPassengerSchema.parse({ ...row, documentMasked: maskDocument(row, deps.documentKey) });

  const ownRow = (userId: string, id: string) =>
    and(eq(savedPassengers.id, id), eq(savedPassengers.userId, userId));

  /** The encrypted document columns for an input; nothing when the stored one is to be kept. */
  function documentColumns(id: string, document: DocumentInput) {
    if (document === undefined) return {};
    if (document === null) return { docType: null, docNoEncrypted: null };
    return { docType: document.type, docNoEncrypted: encryptText(document.number, id, deps.documentKey()) };
  }

  const note = (db: Database, userId: string, action: string, entity: string, entityId: string) =>
    audit(db, { actor: `user:${userId}`, action, entity, entityId });

  return {
    get: withApi(async (req) => reply(profileOf(await reader(req)))),

    update: withApi(async (req) => {
      const user = await writer(req);
      const { preferences, ...fields } = UpdateProfileRequestSchema.parse(await readJson(req));
      const row = await onDb(() =>
        deps.db().transaction(async (tx) => {
          const [locked] = await tx.select().from(users).where(eq(users.id, user.id)).for('update');
          if (!locked) throw new AppError('UNAUTHORIZED');
          const changes = {
            ...fields,
            ...(preferences ? { prefs: { ...locked.prefs, ...preferences } } : {}),
          };
          const changed = Object.entries(changes).flatMap(([key, value]) =>
            value === undefined ? [] : [key],
          );
          if (changed.length === 0) return locked;
          const [updated] = await tx.update(users).set(changes).where(eq(users.id, user.id)).returning();
          if (!updated) throw new AppError('UNAUTHORIZED');
          // Field names only: the values are personal data.
          await audit(tx, {
            actor: `user:${user.id}`,
            action: 'profile.updated',
            entity: 'user',
            entityId: user.id,
            data: { fields: changed },
          });
          return updated;
        }),
      );
      const headers = new Headers();
      if (fields.locale) headers.append('set-cookie', preferenceCookie(LOCALE_COOKIE, fields.locale));
      if (preferences?.banglaNumerals !== undefined) {
        const value = preferences.banglaNumerals ? 'bn' : 'latn';
        headers.append('set-cookie', preferenceCookie(NUMERALS_COOKIE, value));
      }
      return reply(profileOf(row), 200, headers);
    }),

    listPassengers: withApi(async (req) => {
      const user = await reader(req);
      const rows = await onDb(async () =>
        deps
          .db()
          .select()
          .from(savedPassengers)
          .where(eq(savedPassengers.userId, user.id))
          .orderBy(asc(savedPassengers.createdAt)),
      );
      return reply(SavedPassengersResponseSchema.parse({ passengers: rows.map(toSaved) }));
    }),

    addPassenger: withApi(async (req) => {
      const user = await writer(req);
      const { document, dob, ...input } = SavedPassengerInputSchema.parse(await readJson(req));
      const id = crypto.randomUUID();
      const columns = documentColumns(id, document);
      const row = await onDb(() =>
        deps.db().transaction(async (tx) => {
          // Locking the user row makes the limit hold under concurrent requests.
          await tx.select({ id: users.id }).from(users).where(eq(users.id, user.id)).for('update');
          const [total] = await tx
            .select({ n: count() })
            .from(savedPassengers)
            .where(eq(savedPassengers.userId, user.id));
          if ((total?.n ?? 0) >= MAX_SAVED_PASSENGERS) {
            throw new AppError('INVALID_STATE', { details: { reason: 'LIMIT' } });
          }
          const [created] = await tx
            .insert(savedPassengers)
            .values({ ...input, ...columns, id, userId: user.id, dob: dob ?? null })
            .returning();
          if (!created) throw new Error('Passenger was not inserted');
          await note(tx, user.id, 'passenger.saved', 'saved_passenger', id);
          return created;
        }),
      );
      return reply(toSaved(row), 201);
    }),

    updatePassenger: withApi<PassengerContext>(async (req, context) => {
      const user = await writer(req);
      const id = IdSchema.safeParse((await context.params).id);
      if (!id.success) throw new AppError('NOT_FOUND');
      const { document, dob, ...input } = SavedPassengerInputSchema.parse(await readJson(req));
      const columns = documentColumns(id.data, document);
      const row = await onDb(() =>
        deps.db().transaction(async (tx) => {
          const [updated] = await tx
            .update(savedPassengers)
            .set({ ...input, ...columns, dob: dob ?? null, updatedAt: now() })
            .where(ownRow(user.id, id.data))
            .returning();
          if (!updated) throw new AppError('NOT_FOUND');
          await note(tx, user.id, 'passenger.updated', 'saved_passenger', id.data);
          return updated;
        }),
      );
      return reply(toSaved(row));
    }),

    removePassenger: withApi<PassengerContext>(async (req, context) => {
      const user = await writer(req);
      const id = IdSchema.safeParse((await context.params).id);
      if (id.success) {
        await onDb(() =>
          deps.db().transaction(async (tx) => {
            const [removed] = await tx
              .delete(savedPassengers)
              .where(ownRow(user.id, id.data))
              .returning({ id: savedPassengers.id });
            if (removed) await note(tx, user.id, 'passenger.removed', 'saved_passenger', removed.id);
          }),
        );
      }
      return new Response(null, { status: 204, headers: NO_STORE });
    }),
  };
}
