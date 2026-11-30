// Runs once per server instance at boot (Next.js skips it during `next build`).
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { env } = await import('@/env');
  // Report only: a missing variable must not take every page down. Features fail on first use.
  const warnings = env.bootWarnings();
  if (warnings.length > 0) {
    console.warn(
      ['Environment variables missing or invalid:', ...warnings.map((w) => `  - ${w}`)].join('\n'),
    );
  }
  const { initServerObservability } = await import('@/server/observability');
  initServerObservability();
}

export { captureRequestError as onRequestError } from '@/server/observability';
