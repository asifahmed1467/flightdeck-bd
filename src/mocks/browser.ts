/**
 * Browser setup. Load only through a dynamic import guarded by
 * `process.env.NEXT_PUBLIC_API_MOCKING === 'enabled'`, so normal builds never request it.
 * Needs `public/mockServiceWorker.js` (`pnpm exec msw init public --save`).
 */
import { setupWorker } from 'msw/browser';

import { publicEnv } from '@/env.public';

import { attachStorage, mockControls } from './db';
import { handlers } from './handlers';

declare global {
  interface Window {
    __nokshiMocks?: typeof mockControls;
  }
}

let started: Promise<void> | null = null;

async function start(): Promise<void> {
  attachStorage(window.localStorage);
  await setupWorker(...handlers).start({ onUnhandledFrame: 'bypass', quiet: true });
  window.__nokshiMocks = mockControls;
}

/**
 * Starts the mock worker once; resolves when requests are intercepted, so await it before the
 * first fetch. Does nothing unless mocking is enabled.
 */
export function startMocking(): Promise<void> {
  if (!publicEnv.apiMocking) return Promise.resolve();
  started ??= start();
  return started;
}

export { DEMO_USER, mockControls, RATE_LIMITED_EMAIL, type MockScenario } from './db';
