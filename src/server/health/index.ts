/** Production wiring for the health check. */
import { sql } from 'drizzle-orm';

import { env, ENV_GROUPS, type EnvGroup } from '../../env';
import { getDb } from '../db/client';
import { getRedis } from '../redis';
import { createHealthHandler } from './handlers';

// `app` and `observability` are all optional values, so "configured" would say nothing.
const OPTIONAL_ONLY: ReadonlySet<string> = new Set(['app', 'observability']);

export const healthCheck = createHealthHandler({
  // Reads a column from the newest migration, so a missed `db:migrate` shows as "down".
  database: () =>
    env.find('database')
      ? async () => getDb().execute(sql`select fare_poisha from passengers limit 0`)
      : undefined,
  redis: () => (env.find('redis') ? () => getRedis().ping() : undefined),
  configured: () => ({
    ...Object.fromEntries(
      (Object.keys(ENV_GROUPS) as EnvGroup[])
        .filter((group) => !OPTIONAL_ONLY.has(group))
        .map((group) => [group, env.find(group) !== undefined]),
    ),
    observability: env.find('observability')?.SENTRY_DSN !== undefined,
  }),
});
