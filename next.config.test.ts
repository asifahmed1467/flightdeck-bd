import { describe, expect, it } from 'vitest';

import nextConfig from './next.config';

describe('next.config', () => {
  it('does not advertise the framework via X-Powered-By', () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  it('runs React in strict mode', () => {
    expect(nextConfig.reactStrictMode).toBe(true);
  });
});
