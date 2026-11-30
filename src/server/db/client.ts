import { Pool } from '@neondatabase/serverless';
import { drizzle, type NeonDatabase } from 'drizzle-orm/neon-serverless';

import { env } from '@/env';

import * as schema from './schema';

export type Schema = typeof schema;
export type Db = NeonDatabase<Schema> & { $client: Pool };

let db: Db | undefined;

/**
 * Drizzle over Neon's serverless Pool (WebSocket), which supports interactive transactions
 * (needed for booking + seat assignment). Created on first use; throws EnvError if
 * DATABASE_URL is missing. There is deliberately no fallback or in-memory database.
 */
export function getDb(): Db {
  if (!db) {
    const { DATABASE_URL } = env.get('database');
    db = drizzle({ client: new Pool({ connectionString: DATABASE_URL }), schema });
  }
  return db;
}
