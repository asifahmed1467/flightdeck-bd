/** Booking expiry over the production services, for routes that read or sell seats. */
import { getDb } from '../db/client';
import { redisHoldStore } from '../holds/store';
import type { ExpireBookings } from '../holds/sweep';
import { createPublisher } from '../realtime/publisher';
import { expireOverdueBookings } from './expire';

const publisher = createPublisher();

export const expireOverdue: ExpireBookings = (filter, limit) =>
  expireOverdueBookings(
    { db: getDb, store: redisHoldStore, publisher, now: () => new Date() },
    filter,
    limit,
  );
