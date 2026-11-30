/**
 * Browser API client. Every response is checked against its contract, and every
 * failure becomes one typed value the UI can render. Never throws.
 */
import type { z } from 'zod';

import { IDEMPOTENCY_KEY_HEADER } from '@/contracts/common';
import {
  ErrorEnvelopeSchema,
  RateLimitedDetailsSchema,
  SeatTakenDetailsSchema,
  ValidationDetailsSchema,
  type ErrorCode,
  type ValidationIssue,
} from '@/contracts/errors';
import type { Locale } from '@/i18n/config';

export type ApiFailure =
  /** No connection (the browser says so, or the request never arrived). */
  | { kind: 'offline' }
  /** An answer we cannot use: timeout, bad body, mock worker failure. */
  | { kind: 'unavailable'; requestId?: string }
  | {
      kind: 'api';
      code: ErrorCode;
      requestId: string;
      issues: ValidationIssue[];
      retryAfterSeconds: number | null;
      /** SEAT_TAKEN only: which seats went, and similar free ones. */
      seatTaken?: z.output<typeof SeatTakenDetailsSchema>;
    };

export type ApiResult<T> = { ok: true; data: T } | { ok: false; failure: ApiFailure };

export interface ApiOptions {
  locale: Locale;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Sent as the Idempotency-Key header. */
  idempotencyKey?: string;
}

const TIMEOUT_MS = 15_000;

/** In mock mode, requests must wait for the service worker. Compiled out otherwise. */
async function mocksReady(): Promise<void> {
  // The `window` check keeps the browser-only worker out of the server bundle.
  if (typeof window !== 'undefined') {
    if (process.env.NEXT_PUBLIC_API_MOCKING === 'enabled') {
      const { startMocking } = await import('@/mocks/browser');
      await startMocking();
    }
  }
}

function failureFrom(body: unknown, retryAfter: number | null): ApiFailure {
  const parsed = ErrorEnvelopeSchema.safeParse(body);
  if (!parsed.success) return { kind: 'unavailable' };
  const { code, requestId, details } = parsed.data.error;
  const validation = ValidationDetailsSchema.safeParse(details);
  const limited = RateLimitedDetailsSchema.safeParse(details);
  const taken = code === 'SEAT_TAKEN' ? SeatTakenDetailsSchema.safeParse(details) : null;
  return {
    ...(taken?.success ? { seatTaken: taken.data } : {}),
    kind: 'api',
    code,
    requestId,
    issues: validation.success ? validation.data.issues : [],
    retryAfterSeconds: limited.success ? limited.data.retryAfterSeconds : retryAfter,
  };
}

/** Pass `null` as the schema for endpoints that answer 204. */
export async function api<S extends z.ZodType>(
  path: string,
  schema: S | null,
  { locale, method = 'GET', body, idempotencyKey }: ApiOptions,
): Promise<ApiResult<z.output<S>>> {
  try {
    await mocksReady();
  } catch {
    return { ok: false, failure: { kind: 'unavailable' } };
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        'accept-language': locale,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(idempotencyKey ? { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    // fetch rejects with TypeError when the network fails; timeouts are DOMExceptions.
    return { ok: false, failure: { kind: error instanceof TypeError ? 'offline' : 'unavailable' } };
  }

  if (response.ok && schema === null) return { ok: true, data: undefined as z.output<S> };

  const json: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const seconds = Number(response.headers.get('retry-after'));
    return { ok: false, failure: failureFrom(json, seconds > 0 ? Math.ceil(seconds) : null) };
  }

  const parsed = schema?.safeParse(json);
  return parsed?.success ? { ok: true, data: parsed.data } : { ok: false, failure: { kind: 'unavailable' } };
}
