import { bigint, timestamp } from 'drizzle-orm/pg-core';

/** Instants are stored in UTC (`timestamptz`). */
export const instant = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
export const createdAt = () => instant('created_at').notNull().defaultNow();
/** Money: integer poisha. Safe as a JS number up to ৳90 trillion. */
export const poisha = (name: string) => bigint(name, { mode: 'number' });
