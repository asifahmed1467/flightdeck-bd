/**
 * GET /api/realtime/token: a signed Ably TokenRequest limited to subscribing to flight channels,
 * so the API key never reaches the browser. NOT_FOUND when realtime is not configured: the client
 * then polls the seat map instead.
 */
import { createHmac, randomBytes } from 'node:crypto';

import { env } from '../../env';
import { AppError } from '../errors';
import { clientIp, type RateRule } from '../security/rate-limit';
import type { SoftLimit } from '../security/soft-limit';
import { withApi } from '../with-api';

export const TOKEN_RATE_RULE: RateRule = { name: 'realtime-token-ip', limit: 60, windowSeconds: 60 };

const TTL_MS = 60 * 60 * 1000;
const CAPABILITY = JSON.stringify({ 'flight:*': ['subscribe'] });

/** Ably's TokenRequest format: an HMAC over the newline-terminated fields (clientId empty). */
export function createTokenRequest(apiKey: string, now: Date, nonce = randomBytes(16).toString('hex')) {
  const separator = apiKey.indexOf(':');
  const keyName = apiKey.slice(0, separator);
  const timestamp = now.getTime();
  const signed = [keyName, TTL_MS, CAPABILITY, '', timestamp, nonce].map((v) => `${v}\n`).join('');
  const mac = createHmac('sha256', apiKey.slice(separator + 1))
    .update(signed)
    .digest('base64');
  return { keyName, ttl: TTL_MS, capability: CAPABILITY, timestamp, nonce, mac };
}

export function createTokenHandler({
  limit,
  apiKey = () => env.find('realtime')?.ABLY_API_KEY,
  now = () => new Date(),
}: {
  limit: SoftLimit;
  apiKey?: () => string | undefined;
  now?: () => Date;
}) {
  return withApi(async (req) => {
    const key = apiKey();
    if (!key) throw new AppError('NOT_FOUND');
    await limit(TOKEN_RATE_RULE, clientIp(req));
    return Response.json(createTokenRequest(key, now()), { headers: { 'cache-control': 'no-store' } });
  });
}
