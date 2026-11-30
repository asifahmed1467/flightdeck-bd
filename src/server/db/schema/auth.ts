import { sql } from 'drizzle-orm';
import { check, date, index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';

import { createdAt, instant } from './columns';
import { docTypeEnum, localeEnum, passengerTypeEnum } from './enums';

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Always stored lower-case. */
    email: text('email').notNull().unique(),
    phone: text('phone'),
    nameEn: text('name_en').notNull(),
    nameBn: text('name_bn'),
    /** Argon2id encoded hash; null for accounts that only use a social login. */
    passwordHash: text('password_hash'),
    locale: localeEnum('locale').notNull().default('en'),
    prefs: jsonb('prefs').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [check('users_email_lowercase', sql`${t.email} = lower(${t.email})`)],
);

export const sessions = pgTable(
  'sessions',
  {
    /** SHA-256 of the cookie token: a leaked table cannot be replayed. */
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
    expiresAt: instant('expires_at').notNull(),
  },
  (t) => [index('sessions_user_idx').on(t.userId), index('sessions_expires_idx').on(t.expiresAt)],
);

/** Travellers a user keeps for quicker booking. */
export const savedPassengers = pgTable(
  'saved_passengers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    fullName: text('full_name').notNull(),
    type: passengerTypeEnum('type').notNull(),
    dob: date('dob'),
    docType: docTypeEnum('doc_type'),
    /** AES-256-GCM ciphertext bound to this row's id; the plain number is never stored. */
    docNoEncrypted: text('doc_no_encrypted'),
    createdAt: createdAt(),
    updatedAt: instant('updated_at').notNull().defaultNow(),
  },
  (t) => [index('saved_passengers_user_idx').on(t.userId, t.createdAt)],
);
