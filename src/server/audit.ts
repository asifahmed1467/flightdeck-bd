import { auditLogs } from './db/schema';
import type { Database } from './db/types';

/** Appends an audit entry. Never pass passwords, tokens, emails or document numbers. */
export async function audit(db: Database, entry: typeof auditLogs.$inferInsert): Promise<void> {
  await db.insert(auditLogs).values(entry);
}
