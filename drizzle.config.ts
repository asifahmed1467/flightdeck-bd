import { existsSync } from 'node:fs';

import { defineConfig } from 'drizzle-kit';

import { EnvError } from './src/env';

// `generate` and `check` only diff the schema files; everything else needs a database.
const offlineCommand = process.argv.some((arg) => arg === 'generate' || arg === 'check');

// drizzle-kit does not load .env files itself. Offline commands never read them.
if (!offlineCommand) {
  for (const file of ['.env.local', '.env']) {
    if (existsSync(file)) process.loadEnvFile(file);
  }
}

// Migrations use the direct (unpooled) Neon connection when available.
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

if (!url && !offlineCommand) {
  throw new EnvError(['DATABASE_URL'], ['DATABASE_URL (or DATABASE_URL_UNPOOLED) is not set (database)']);
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/server/db/schema/index.ts',
  out: './drizzle',
  strict: true,
  verbose: true,
  ...(url ? { dbCredentials: { url } } : {}),
});
