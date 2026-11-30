/**
 * Seat hold routes (contracts/hold.ts). Redis holds the locks (`SET NX EX 600`); the database's
 * UNIQUE(flight_id, seat_no) stays the final guard when a hold becomes a booking. Unlike reads,
 * holds fail closed: without Redis or the database nothing is held.
 */
import { createHash } from 'node:crypto';

import { isBookable } from '../../config/search-results';
import { IDEMPOTENCY_KEY_HEADER, IdempotencyKeySchema, IdSchema } from '../../contracts/common';
import {
  CreateHoldRequestSchema,
  HOLD_TTL_SECONDS,
  HoldSchema,
  HoldsResponseSchema,
} from '../../contracts/hold';
import { EnvError } from '../../env';
import { requireUser } from '../auth/session';
import type { Database } from '../db/types';
import { AppError, isAppError } from '../errors';
import type { RealtimePublisher } from '../realtime/publisher';
import { readJson } from '../request';
import { type RetryOptions, withRetry, withTimeout } from '../resilience';
import { type FlightData, loadFlight, loadSoldSeats } from '../search/repository';
import { enforceRateLimit, type RateLimitStore, type RateRule } from '../security/rate-limit';
import { seatsOf, suggestSeats } from '../seats/view';
import { withApi } from '../with-api';
import {
  findRecord,
  freeSlot,
  heldSeats,
  type HoldRecord,
  isActive,
  lockSeats,
  releaseRecord,
  reserveSlot,
  saveRecord,
  unlockSeats,
  userHoldIds,
} from './locks';
import type { HoldStore } from './store';
import { sweepExpiredHolds } from './sweep';

export const HOLD_RATE_RULE: RateRule = { name: 'holds-user', limit: 20, windowSeconds: 60 };

/** How long an unfinished request blocks a retry with the same key (if the function dies). */
const PENDING_SECONDS = 30;
/** How long a finished key keeps answering with its hold. */
const IDEMPOTENCY_SECONDS = 24 * 60 * 60;
const PENDING_POLLS = 10;
const STORE_TIMEOUT_MS = 3000;
const DB_TIMEOUT_MS = 5000;
/** Expired holds cleared after a new hold, so releases are announced between cron runs. */
const SWEEP_AFTER_HOLD = 5;

export type HoldContext = { params: Promise<{ holdId: string }> };

export type HoldDeps = {
  db: () => Database;
  store: HoldStore;
  rateLimit: RateLimitStore;
  publisher: RealtimePublisher;
  now?: () => Date;
  retry?: RetryOptions;
  sleep?: (ms: number) => Promise<void>;
};

type Idempotency = { hash: string; holdId: string; done: boolean };

const reply = (record: HoldRecord, status: number) =>
  // `parse` drops the owner's user id.
  Response.json(HoldSchema.parse(record), { status, headers: { 'cache-control': 'no-store' } });

/** Any store failure becomes "try again": a hold is never assumed. */
function guarded(store: HoldStore): HoldStore {
  const wrap =
    <A extends unknown[], R>(operation: (...args: A) => Promise<R>) =>
    async (...args: A): Promise<R> => {
      try {
        return await withTimeout(operation(...args), STORE_TIMEOUT_MS);
      } catch (cause) {
        throw new AppError('UPSTREAM_UNAVAILABLE', { cause, retryAfterSeconds: 5 });
      }
    };
  return {
    setNx: wrap(store.setNx),
    set: wrap(store.set),
    getMany: wrap(store.getMany),
    deleteIfEquals: wrap(store.deleteIfEquals),
    delete: wrap(store.delete),
    schedule: wrap(store.schedule),
    due: wrap(store.due),
    unschedule: wrap(store.unschedule),
  };
}

export function createHoldHandlers(deps: HoldDeps) {
  const now = deps.now ?? (() => new Date());
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const store = guarded(deps.store);

  async function read<T>(query: (db: Database) => Promise<T>): Promise<T> {
    try {
      return await withRetry(async () => withTimeout(query(deps.db()), DB_TIMEOUT_MS), {
        deadlineMs: 2 * DB_TIMEOUT_MS,
        retryable: (error) => !(error instanceof EnvError) && !isAppError(error),
        ...deps.retry,
      });
    } catch (cause) {
      if (isAppError(cause)) throw cause;
      throw new AppError('UPSTREAM_UNAVAILABLE', { cause, retryAfterSeconds: 10 });
    }
  }

  const userFor = (req: Request) => read(() => requireUser(deps.db, req, now()));

  async function bookableFlight(flightId: string, seatNos: string[]): Promise<FlightData> {
    const data = await read((db) => loadFlight(db, flightId));
    if (!data) throw new AppError('NOT_FOUND');
    if (data.record.status === 'CANCELLED') throw new AppError('INVALID_STATE');
    if (!isBookable(data.record, now())) throw new AppError('FLIGHT_DEPARTED');
    const exists = new Set(seatsOf(data, now()).map((s) => s.seatNo));
    if (!seatNos.every((seatNo) => exists.has(seatNo))) {
      const issue = { path: 'seatNos', code: 'custom', rule: 'seat.seatNo.invalid' };
      throw new AppError('VALIDATION', { details: { issues: [issue] } });
    }
    return data;
  }

  async function seatTaken(data: FlightData, lost: string[]): Promise<AppError> {
    const flightId = data.record.id;
    const seats = seatsOf(data, now());
    const seatNos = seats.map((s) => s.seatNo);
    const held = (await heldSeats(store, [{ flightId, seatNos }])).get(flightId);
    const unavailable = new Set([...lost, ...data.soldSeats, ...(held?.keys() ?? [])]);
    return new AppError('SEAT_TAKEN', {
      details: { seatNos: lost, suggestions: suggestSeats(seats, lost[0] ?? '', unavailable) },
    });
  }

  /** Locks the seats under a new hold, or throws without leaving anything behind. */
  async function acquire(userId: string, holdId: string, flightId: string, seatNos: string[]) {
    const data = await bookableFlight(flightId, seatNos);
    const createdAt = now();
    if (!(await reserveSlot(store, userId, holdId))) throw new AppError('HOLD_LIMIT_REACHED');
    const wanted = { flightId, seatNos };
    try {
      const refused = await lockSeats(store, holdId, wanted);
      if (refused.length > 0) throw await seatTaken(data, refused);
      // Checked after locking, so a sale that finished meanwhile is not missed.
      const sold = await read((db) => loadSoldSeats(db, flightId, seatNos));
      if (sold.length > 0) throw await seatTaken(data, sold);

      const bySeat = new Map(seatsOf(data, createdAt).map((s) => [s.seatNo, s]));
      const record: HoldRecord = {
        holdId,
        userId,
        flightId,
        seats: seatNos.flatMap((seatNo) => {
          const seat = bySeat.get(seatNo);
          return seat ? [{ seatNo, classCode: seat.classCode, pricePoisha: seat.pricePoisha }] : [];
        }),
        createdAt: createdAt.toISOString(),
        expiresAt: new Date(createdAt.getTime() + HOLD_TTL_SECONDS * 1000).toISOString(),
      };
      await saveRecord(store, record);
      return record;
    } catch (error) {
      // Best effort: whatever cannot be undone now expires with its TTL.
      await Promise.allSettled([unlockSeats(store, holdId, wanted), freeSlot(store, userId, holdId)]);
      throw error;
    }
  }

  /** The answer for a key that was used before. */
  async function replay(key: string, hash: string): Promise<Response> {
    for (let attempt = 0; attempt < PENDING_POLLS; attempt += 1) {
      const [value] = await store.getMany([key]);
      const previous = value as Idempotency | null;
      if (!previous) break; // The first request failed: the client can retry.
      if (previous.hash !== hash) throw new AppError('IDEMPOTENCY_CONFLICT');
      if (previous.done) {
        const record = await findRecord(store, previous.holdId);
        if (!record || !isActive(record, now())) throw new AppError('HOLD_EXPIRED');
        return reply(record, 200);
      }
      await sleep(200);
    }
    throw new AppError('UPSTREAM_UNAVAILABLE', { retryAfterSeconds: 1 });
  }

  return {
    create: withApi(async (req) => {
      const user = await userFor(req);
      await enforceRateLimit(deps.rateLimit, HOLD_RATE_RULE, user.id);
      const idempotencyKey = IdempotencyKeySchema.parse(req.headers.get(IDEMPOTENCY_KEY_HEADER) ?? '');
      const { flightId, seatNos } = CreateHoldRequestSchema.parse(await readJson(req));

      const key = `idem:hold:${user.id}:${idempotencyKey}`;
      const hash = createHash('sha256')
        .update(JSON.stringify([flightId, [...seatNos].sort()]))
        .digest('base64url');
      const holdId = crypto.randomUUID();
      const claim: Idempotency = { hash, holdId, done: false };
      const [first] = await store.setNx([{ key, value: claim, ttlSeconds: PENDING_SECONDS }]);
      if (!first) return replay(key, hash);

      let record: HoldRecord | undefined;
      try {
        record = await acquire(user.id, holdId, flightId, seatNos);
        await store.set(key, { ...claim, done: true }, IDEMPOTENCY_SECONDS);
      } catch (error) {
        // A hold the client will never learn about must not keep the seats.
        if (record) await releaseRecord(store, record).catch(() => undefined);
        await store.delete(key).catch(() => undefined);
        throw error;
      }
      await deps.publisher.publish({ name: 'seat.held', flightId, seatNos, holdId });
      await sweepExpiredHolds({ ...deps, store, now }, SWEEP_AFTER_HOLD).catch((error: unknown) => {
        console.warn('[holds] sweep failed', error);
      });
      return reply(record, 201);
    }),

    list: withApi(async (req) => {
      const user = await userFor(req);
      const ids = await userHoldIds(store, user.id);
      const records = await Promise.all(ids.map((id) => findRecord(store, id)));
      const holds = records
        .filter((r): r is HoldRecord => r !== null && isActive(r, now()))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return Response.json(HoldsResponseSchema.parse({ holds }), {
        headers: { 'cache-control': 'no-store' },
      });
    }),

    /** Idempotent: unknown, expired and other people's holds all answer 204 and change nothing. */
    release: withApi<HoldContext>(async (req, context) => {
      const user = await userFor(req);
      const id = IdSchema.safeParse((await context.params).holdId);
      const record = id.success ? await findRecord(store, id.data) : null;
      if (record && record.userId === user.id) {
        const freed = await releaseRecord(store, record);
        await deps.publisher.publish({
          name: 'seat.released',
          flightId: record.flightId,
          seatNos: freed,
          holdId: record.holdId,
        });
      }
      return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
    }),
  };
}
