/**
 * E2E against the production build with the API mocked in the browser.
 * It must never touch a real service, even when .env.local exists: every
 * variable in docs/env.example is overridden with a blank (process env wins
 * over .env files), and the server runs with outbound connections blocked.
 */
import { readFileSync } from 'node:fs';

import { defineConfig, type PlaywrightTestProject } from '@playwright/test';

const PORT = 3123;
const baseURL = `http://localhost:${PORT}`;

const blanked = Object.fromEntries(
  [...readFileSync('docs/env.example', 'utf8').matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map((m) => [
    m[1] ?? '',
    '',
  ]),
);

const viewports = [
  { name: 'iphone-440', viewport: { width: 440, height: 956 } },
  { name: 'android-360', viewport: { width: 360, height: 800 } },
];

const graphics = [
  { name: 'webgl', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  { name: 'no-webgl', args: ['--disable-webgl', '--disable-3d-apis'] },
];

const projects: PlaywrightTestProject[] = viewports.flatMap((device) =>
  graphics.map((gpu) => ({
    name: `${device.name}-${gpu.name}`,
    use: {
      viewport: device.viewport,
      hasTouch: true,
      isMobile: true,
      launchOptions: { args: gpu.args },
    },
    metadata: { webgl: gpu.name === 'webgl' },
  })),
);

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // Software WebGL is CPU hungry.
  workers: 2,
  timeout: 150_000,
  expect: { timeout: 15_000 },
  forbidOnly: !!process.env['CI'],
  reporter: [['list']],
  use: { baseURL, locale: 'en-US', trace: 'retain-on-failure' },
  projects,
  webServer: {
    command: [
      'node node_modules/next/dist/bin/next build',
      `node --require ./e2e/block-network.cjs node_modules/next/dist/bin/next start -p ${PORT}`,
    ].join(' && '),
    url: `${baseURL}/login`,
    timeout: 300_000,
    reuseExistingServer: false,
    env: {
      ...blanked,
      NEXT_PUBLIC_API_MOCKING: 'enabled',
      NEXT_TELEMETRY_DISABLED: '1',
      VERCEL_ENV: '',
    },
  },
});
