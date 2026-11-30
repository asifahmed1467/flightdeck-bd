/** GET /api/boarding-pass/:pnr (contracts/boarding-pass.ts): confirmed bookings, owner only. */
import { and, eq, lt } from 'drizzle-orm';

import { layoutSeats } from '../../config/fleet';
import { BoardingPassResponseSchema } from '../../contracts/boarding-pass';
import type { CabinClass } from '../../contracts/common';
import { requireUser } from '../auth/session';
import type { BookingSeatDeps } from '../bookings/expire';
import { findOwnBooking, type PnrContext } from '../bookings/lookup';
import { loadPassengers } from '../bookings/view';
import { onDb } from '../db/guard';
import { bookings } from '../db/schema';
import { AppError } from '../errors';
import { loadFlight } from '../search/repository';
import type { RateLimitStore, RateRule } from '../security/rate-limit';
import { softLimiter } from '../security/soft-limit';
import { seatsOf } from '../seats/view';
import { withApi } from '../with-api';
import { signQrToken } from './qr';

export const BOARDING_PASS_RATE_RULE: RateRule = { name: 'boarding-pass-user', limit: 60, windowSeconds: 60 };

const BOARDING_MINUTES = 40;
const GATE_CLOSES_MINUTES = 20;
/** A token stays verifiable this long after arrival, to cover delays. */
const TOKEN_GRACE_SECONDS = 24 * 60 * 60;

const GROUPS = { BIZ: 'PRIORITY', POSH: 'PRIORITY', STD: '1', LITE: '2' } as const satisfies Record<
  CabinClass,
  string
>;

export type BoardingPassDeps = Omit<BookingSeatDeps, 'now'> & {
  qrSecret: () => string;
  /** Optional: without it the route is not rate limited. */
  rateLimit?: RateLimitStore;
  now?: () => Date;
};

export function createBoardingPassHandlers(input: BoardingPassDeps) {
  const deps = { ...input, now: input.now ?? (() => new Date()) };

  // Fails open: a pass must load even if the limiter is unreachable.
  const softLimit = deps.rateLimit ? softLimiter(deps.rateLimit) : undefined;

  return {
    get: withApi<PnrContext>(async (req, context) => {
      const user = await onDb(() => requireUser(deps.db, req, deps.now()));
      await softLimit?.(BOARDING_PASS_RATE_RULE, user.id);
      const booking = await findOwnBooking(deps, user.id, (await context.params).pnr);
      if (booking.status !== 'CONFIRMED') throw new AppError('INVALID_STATE');
      const secret = deps.qrSecret();

      const { data, travellers, earlier } = await onDb(async () => ({
        data: await loadFlight(deps.db(), booking.flightId),
        travellers: await loadPassengers(deps.db(), booking.id),
        earlier: await deps
          .db()
          .select({ id: bookings.id })
          .from(bookings)
          .where(
            and(
              eq(bookings.userId, user.id),
              eq(bookings.status, 'CONFIRMED'),
              lt(bookings.createdAt, booking.createdAt),
            ),
          )
          .limit(1),
      }));
      if (!data) throw new AppError('NOT_FOUND');
      const { record } = data;
      const now = deps.now();
      const departure = Date.parse(record.depAt);
      const before = (minutes: number) => new Date(departure - minutes * 60_000).toISOString();

      const order = layoutSeats(data.aircraftType.layout).map((s) => s.seatNo);
      const scores = new Map(seatsOf(data, now).map((s) => [s.seatNo, s.score]));
      let infants = 0;
      const passengers = travellers.map((p) => ({
        passengerId: p.id,
        fullName: p.fullName,
        type: p.type,
        seatNo: p.seatNo,
        classCode: p.classCode,
        // Unique per flight: the seat's place in the cabin; lap infants come after every seat.
        sequence: p.seatNo ? order.indexOf(p.seatNo) + 1 : order.length + ++infants,
        boardingGroup: GROUPS[p.classCode],
        seatScore: (p.seatNo ? scores.get(p.seatNo) : undefined) ?? null,
        firstFlight: earlier.length === 0,
        qrToken: signQrToken(
          {
            pnr: booking.pnr,
            passengerId: p.id,
            flightId: booking.flightId,
            seatNo: p.seatNo,
            dep: Math.floor(departure / 1000),
            exp: Math.floor(Date.parse(record.arrAt) / 1000) + TOKEN_GRACE_SECONDS,
          },
          secret,
        ),
      }));

      const body = BoardingPassResponseSchema.parse({
        pnr: booking.pnr,
        flight: {
          ...record,
          boardingAt: before(BOARDING_MINUTES),
          gateClosesAt: before(GATE_CLOSES_MINUTES),
          gate: data.gate,
        },
        passengers,
        issuedAt: now.toISOString(),
      });
      // The service worker caches it for offline use; shared caches must not.
      return Response.json(body, { headers: { 'cache-control': 'private, no-cache' } });
    }),
  };
}
