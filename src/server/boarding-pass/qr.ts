/**
 * Boarding pass QR tokens: `base64url(payload).base64url(HMAC-SHA256)`. No names or document
 * data inside. `verifyQrToken` is what a gate scanner endpoint would call.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

import { z } from 'zod';

import { QrTokenSchema } from '../../contracts/boarding-pass';

const PayloadSchema = z.object({
  v: z.literal(1),
  pnr: z.string(),
  passengerId: z.string(),
  flightId: z.string(),
  seatNo: z.string().nullable(),
  /** Seconds since the epoch. */
  dep: z.int(),
  exp: z.int(),
});
export type QrPayload = z.infer<typeof PayloadSchema>;

const sign = (body: string, secret: string) => createHmac('sha256', secret).update(body).digest('base64url');

export function signQrToken(payload: Omit<QrPayload, 'v'>, secret: string): string {
  const body = Buffer.from(JSON.stringify({ v: 1, ...payload })).toString('base64url');
  return `${body}.${sign(body, secret)}`;
}

/** The payload of an authentic, unexpired token; null for anything else. */
export function verifyQrToken(token: string, secret: string, now = new Date()): QrPayload | null {
  if (!QrTokenSchema.safeParse(token).success) return null;
  const [body = '', signature = ''] = token.split('.');
  const expected = Buffer.from(sign(body, secret));
  const given = Buffer.from(signature);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const payload = PayloadSchema.parse(JSON.parse(Buffer.from(body, 'base64url').toString('utf8')));
    return payload.exp * 1000 > now.getTime() ? payload : null;
  } catch {
    return null;
  }
}
