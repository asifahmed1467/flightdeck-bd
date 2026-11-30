import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';

import type * as schema from './schema';

/** Any Postgres driver over our schema: Neon in the app, PGlite in tests. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;
