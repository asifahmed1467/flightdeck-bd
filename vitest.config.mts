import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  // Never load .env files in tests (.env.local holds real credentials).
  envDir: false,
  test: {
    setupFiles: ['./src/test-setup.ts'],
    environment: 'node',
    include: ['**/*.test.{ts,tsx}'],
    exclude: ['node_modules/**', '.next/**', 'monitor/**', 'progress/**', 'e2e/**'],
  },
});
