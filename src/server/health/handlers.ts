/** GET /api/health (contracts/health.ts): can this deployment reach what it needs to sell seats? */
import { type CheckStatus, HealthResponseSchema, type HealthResponse } from '../../contracts/health';
import { withTimeout } from '../resilience';
import { assertCron, type CronSecret, envCronSecret } from '../security/cron-auth';
import { withApi } from '../with-api';

const TIMEOUT_MS = 3000;
/** Frequent or hostile callers share one result, so they cannot load the database. */
const REUSE_MS = 10_000;

/** `probe` is undefined when the dependency is not configured. */
export type Dependency = () => (() => Promise<unknown>) | undefined;

export type HealthDeps = {
  database: Dependency;
  redis: Dependency;
  configured: () => Record<string, boolean>;
  cronSecret?: CronSecret;
  now?: () => Date;
};

async function check(name: string, dependency: Dependency): Promise<CheckStatus> {
  const probe = dependency();
  if (!probe) return 'unconfigured';
  try {
    await withTimeout(probe(), TIMEOUT_MS);
    return 'ok';
  } catch (error) {
    console.error(`[health] ${name} is down`, error);
    return 'down';
  }
}

export function createHealthHandler(deps: HealthDeps) {
  const now = deps.now ?? (() => new Date());
  let last: { at: number; result: Promise<HealthResponse> } | undefined;

  async function run(): Promise<HealthResponse> {
    const [database, redis] = await Promise.all([
      check('database', deps.database),
      check('redis', deps.redis),
    ]);
    const status = database === 'ok' && redis === 'ok' ? 'ok' : 'degraded';
    return { status, checks: { database, redis }, checkedAt: now().toISOString() };
  }

  function isOperator(req: Request): boolean {
    try {
      assertCron(req, deps.cronSecret ?? envCronSecret);
      return true;
    } catch {
      return false;
    }
  }

  return withApi(async (req) => {
    const at = now().getTime();
    if (!last || at - last.at >= REUSE_MS) last = { at, result: run() };
    const result = await last.result;
    const body = isOperator(req) ? { ...result, configured: deps.configured() } : result;
    return Response.json(HealthResponseSchema.parse(body), {
      status: result.status === 'ok' ? 200 : 503,
      headers: { 'cache-control': 'no-store' },
    });
  });
}
