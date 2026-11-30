import { describe, expect, it } from 'vitest';

import { env } from './env';

describe('test environment', () => {
  it('has no service credentials', () => {
    for (const group of ['database', 'redis', 'auth'] as const) expect(env.find(group)).toBeUndefined();
  });
});
