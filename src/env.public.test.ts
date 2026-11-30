import { describe, expect, it } from 'vitest';

import { parsePublicEnv } from './env.public';

describe('public env: API mocking', () => {
  it('is off unless explicitly enabled', () => {
    expect(parsePublicEnv({}).apiMocking).toBe(false);
    expect(parsePublicEnv({ NEXT_PUBLIC_API_MOCKING: '' }).apiMocking).toBe(false);
    expect(parsePublicEnv({ NEXT_PUBLIC_API_MOCKING: 'true' }).apiMocking).toBe(false);
    expect(parsePublicEnv({ NEXT_PUBLIC_SENTRY_DSN: 'nonsense' }).NEXT_PUBLIC_SENTRY_DSN).toBeUndefined();
  });

  it('works locally and on previews', () => {
    for (const deploy of ['', 'preview', 'development']) {
      const env = parsePublicEnv({ NEXT_PUBLIC_API_MOCKING: 'enabled', NEXT_PUBLIC_DEPLOY_ENV: deploy });
      expect(env.apiMocking).toBe(true);
    }
  });

  it('cannot be enabled on a Vercel production deployment', () => {
    expect(() =>
      parsePublicEnv({ NEXT_PUBLIC_API_MOCKING: 'enabled', NEXT_PUBLIC_DEPLOY_ENV: 'production' }),
    ).toThrow(/production/);
  });
});
