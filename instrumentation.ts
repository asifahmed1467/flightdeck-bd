// Runs once per server instance at boot (Next.js skips it during `next build`).
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { env } = await import('@/env');
  // Fails fast on partly-set or invalid variables; on Vercel production, on any missing one.
  env.validateAtBoot();
  const { initServerObservability } = await import('@/server/observability');
  initServerObservability();
}

export { captureRequestError as onRequestError } from '@/server/observability';
