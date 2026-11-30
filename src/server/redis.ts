import { Redis } from '@upstash/redis';

import { env } from '@/env';

let redis: Redis | undefined;

/**
 * Upstash Redis over REST (KV_REST_API_* from the Vercel Marketplace integration). Created on
 * first use; throws EnvError if the variables are missing. Never falls back to an in-memory
 * store: seat holds must be shared across all function instances.
 */
export function getRedis(): Redis {
  if (!redis) {
    const { KV_REST_API_URL, KV_REST_API_TOKEN } = env.get('redis');
    redis = new Redis({
      url: KV_REST_API_URL,
      token: KV_REST_API_TOKEN,
      enableTelemetry: false,
      retry: { retries: 3, backoff: (attempt) => Math.round(Math.random() * 50 * 2 ** attempt) },
    });
  }
  return redis;
}
