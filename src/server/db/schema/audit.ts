import { bigserial, index, jsonb, pgTable, text } from 'drizzle-orm/pg-core';

import { instant } from './columns';

/** Append-only. `data` must never contain passwords, tokens or document numbers. */
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    /** "user:<id>", "anonymous" or "system". */
    actor: text('actor').notNull(),
    action: text('action').notNull(),
    entity: text('entity').notNull(),
    entityId: text('entity_id'),
    data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
    at: instant('at').notNull().defaultNow(),
  },
  (t) => [index('audit_logs_entity_idx').on(t.entity, t.entityId)],
);
