import { healthCheck } from '@/server/health';

// Always runs: a prerendered health check would report the build machine.
export const dynamic = 'force-dynamic';

export const GET = healthCheck;
