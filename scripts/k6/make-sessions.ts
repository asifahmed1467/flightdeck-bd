/**
 * Creates throwaway users with sessions for the k6 hold test and writes their cookies to
 * scripts/k6/sessions.json (git-ignored). Writes to the database in DATABASE_URL, which must be set
 * in the shell (no .env file is loaded): use a local or
 * staging branch only. The users cannot log in with a password.
 */
import { writeFile } from 'node:fs/promises';

import { SESSION_COOKIE } from '../../src/contracts/auth';
import { createSession } from '../../src/server/auth/session';
import { getDb } from '../../src/server/db/client';
import { users } from '../../src/server/db/schema';

const USERS = 200;

async function main() {
  if (process.env.LOAD_TEST !== 'yes' || process.env.VERCEL_ENV === 'production') {
    throw new Error('Refusing to run: set LOAD_TEST=yes, and never point this at production');
  }
  const db = getDb();
  const run = Date.now();
  const sessions: { cookie: string }[] = [];
  for (let i = 0; i < USERS; i += 1) {
    const [user] = await db
      .insert(users)
      .values({ email: `load-${run}-${i}@example.test`, nameEn: 'Load test', passwordHash: null })
      .returning();
    if (!user) throw new Error('Could not create a user');
    sessions.push({ cookie: `${SESSION_COOKIE}=${await createSession(db, user.id)}` });
  }
  await writeFile(new URL('./sessions.json', import.meta.url), JSON.stringify(sessions));
  await db.$client.end();
  console.log(`Wrote ${sessions.length} sessions`);
}

await main();
