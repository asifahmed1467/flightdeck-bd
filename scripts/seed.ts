/** `pnpm db:seed`: writes to the database in DATABASE_URL (environment, .env.local or .env). */
import { existsSync } from 'node:fs';

for (const file of ['.env.local', '.env']) {
  if (existsSync(file)) process.loadEnvFile(file);
}

async function main() {
  // Imported after the env files are loaded.
  const { getDb } = await import('../src/server/db/client');
  const { seedDatabase } = await import('../src/server/db/seed');
  const db = getDb();
  try {
    const result = await seedDatabase(db);
    console.log(`Seeded ${result.flights} flights and ${result.fares} fares.`);
  } finally {
    await db.$client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
