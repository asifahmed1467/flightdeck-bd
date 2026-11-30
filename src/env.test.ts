import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { createEnv, EnvError } from './env';

const KEY_32 = Buffer.alloc(32, 7).toString('base64');

const full = {
  DATABASE_URL: 'postgresql://u:p@ep-x-pooler.ap-southeast-1.aws.neon.tech/db?sslmode=require',
  DATABASE_URL_UNPOOLED: 'postgresql://u:p@ep-x.ap-southeast-1.aws.neon.tech/db?sslmode=require',
  KV_REST_API_URL: 'https://example-1234.upstash.io',
  KV_REST_API_TOKEN: 'token',
  AUTH_SECRET: 'a'.repeat(32),
  ABLY_API_KEY: 'appid.keyid:secretpart',
  SSLCZ_STORE_ID: 'store',
  SSLCZ_STORE_PASSWORD: 'pass@ssl',
  RESEND_API_KEY: 're_123',
  EMAIL_FROM: 'Nokshi Air <tickets@example.com>',
  QR_SIGNING_SECRET: 'q'.repeat(32),
  DOC_ENCRYPTION_KEY: KEY_32,
  CRON_SECRET: 'c'.repeat(32),
};

describe('createEnv().get', () => {
  it('parses a group lazily and only validates that group', () => {
    const env = createEnv({ DATABASE_URL: full.DATABASE_URL });
    expect(env.get('database').DATABASE_URL).toBe(full.DATABASE_URL);
    expect(() => env.get('redis')).toThrow(EnvError);
  });

  it('fails with a message naming the missing variables, never their values', () => {
    const env = createEnv({ KV_REST_API_URL: 'http://insecure.example', KV_REST_API_TOKEN: 'sekret' });
    let caught: unknown;
    try {
      env.get('redis');
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(EnvError);
    const message = (caught as EnvError).message;
    expect(message).toContain('KV_REST_API_URL');
    expect(message).not.toContain('sekret');
    expect((caught as EnvError).keys).toEqual(['KV_REST_API_URL']);
  });

  it('treats empty strings (copied from .env.example) as unset', () => {
    const env = createEnv({ DATABASE_URL: '' });
    expect(() => env.get('database')).toThrow(/DATABASE_URL/);
  });

  it('rejects a non-Postgres DATABASE_URL', () => {
    const env = createEnv({ DATABASE_URL: 'mysql://x' });
    expect(() => env.get('database')).toThrow(/DATABASE_URL/);
  });

  it('coerces SSLCZ_IS_LIVE strictly and defaults it to false', () => {
    expect(createEnv(full).get('payments').SSLCZ_IS_LIVE).toBe(false);
    expect(createEnv({ ...full, SSLCZ_IS_LIVE: 'true' }).get('payments').SSLCZ_IS_LIVE).toBe(true);
    expect(() => createEnv({ ...full, SSLCZ_IS_LIVE: 'yes' }).get('payments')).toThrow(/SSLCZ_IS_LIVE/);
  });

  it('requires DOC_ENCRYPTION_KEY to decode to 32 bytes', () => {
    expect(createEnv(full).get('security').DOC_ENCRYPTION_KEY).toBe(KEY_32);
    const short = Buffer.alloc(16, 1).toString('base64');
    expect(() => createEnv({ ...full, DOC_ENCRYPTION_KEY: short }).get('security')).toThrow(
      /DOC_ENCRYPTION_KEY/,
    );
  });

  it('allows observability to be fully unset', () => {
    expect(createEnv({}).get('observability').SENTRY_DSN).toBeUndefined();
  });
});

describe('createEnv().find', () => {
  it('returns undefined instead of throwing for a missing or invalid group', () => {
    expect(createEnv({}).find('payments')).toBeUndefined();
    expect(createEnv({ SENTRY_DSN: 'not-a-url' }).find('observability')).toBeUndefined();
  });
});

describe('createEnv().bootWarnings', () => {
  const warnings = (source: Record<string, string>) => createEnv(source).bootWarnings().join('\n');

  it('never throws, even on Vercel production with nothing set', () => {
    expect(() => createEnv({ VERCEL_ENV: 'production' }).bootWarnings()).not.toThrow();
  });

  it('reports only the variables needed now when nothing is set', () => {
    const text = warnings({ VERCEL_ENV: 'production' });
    for (const key of ['DATABASE_URL', 'KV_REST_API_URL', 'KV_REST_API_TOKEN']) expect(text).toContain(key);
    for (const key of ['AUTH_SECRET', 'ABLY_API_KEY', 'SSLCZ_STORE_ID', 'RESEND_API_KEY', 'CRON_SECRET']) {
      expect(text).not.toContain(key);
    }
  });

  it('is silent when database and Redis are set and optional features are blank', () => {
    const { DATABASE_URL, KV_REST_API_URL, KV_REST_API_TOKEN } = full;
    expect(warnings({ DATABASE_URL, KV_REST_API_URL, KV_REST_API_TOKEN })).toBe('');
  });

  it('describes blank variables as not set', () => {
    expect(warnings({ KV_REST_API_URL: '', KV_REST_API_TOKEN: '' })).toContain(
      'KV_REST_API_TOKEN is not set',
    );
  });

  it('reports an invalid optional variable without printing its value', () => {
    const text = warnings({ ...full, CRON_SECRET: 'hunter2' });
    expect(text).toContain('CRON_SECRET');
    expect(text).not.toContain('hunter2');
  });

  it('lists only needed variables for an unedited copy of .env.example', () => {
    const example = Object.fromEntries(
      readFileSync(join(import.meta.dirname, '..', '.env.example'), 'utf8')
        .split(/\r?\n/)
        .filter((line) => /^[A-Z_]+=/.test(line))
        .map((line) => {
          const [key = '', ...rest] = line.split('=');
          return [key, rest.join('=').replace(/^"|"$/g, '')];
        }),
    );
    expect(Object.keys(example)).toContain('DATABASE_URL');
    expect(Object.keys(example)).not.toContain('NEXT_PUBLIC_ENABLE_DEV_BUILD_VIEWER');
    expect(createEnv(example).bootWarnings()).toHaveLength(3);
  });
});
