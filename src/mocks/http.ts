/** Shared request/response plumbing for the mock handlers: same envelope as `withApi()`. */
import { delay, HttpResponse, type JsonBodyType } from 'msw';
import type { z } from 'zod';

import { IDEMPOTENCY_KEY_HEADER, IdempotencyKeySchema } from '@/contracts/common';
import { REQUEST_ID_HEADER, type ErrorCode, type ValidationIssue } from '@/contracts/errors';
import { ERROR_DEFINITIONS, toValidationIssues, type Locale } from '@/lib/error-definitions';

import { state, sweepHolds, type MockUser } from './db';

/** Thrown inside a handler to answer with the contract error envelope. */
export class MockError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly details?: Record<string, unknown>,
  ) {
    super(code);
  }
}

export const invalid = (path: string, rule: NonNullable<ValidationIssue['rule']>) =>
  new MockError('VALIDATION', { issues: [{ path, code: 'custom', rule }] });

const localeOf = (request: Request): Locale =>
  request.headers.get('accept-language')?.toLowerCase().startsWith('bn') ? 'bn' : 'en';

function errorResponse(request: Request, { code, details }: MockError) {
  const requestId = crypto.randomUUID();
  const { status, message } = ERROR_DEFINITIONS[code];
  const headers: Record<string, string> = { [REQUEST_ID_HEADER]: requestId };
  const retryAfter = details?.['retryAfterSeconds'];
  if (typeof retryAfter === 'number') headers['retry-after'] = String(retryAfter);
  const error = { code, message: message[localeOf(request)], requestId, ...(details ? { details } : {}) };
  return HttpResponse.json({ error } as JsonBodyType, { status, headers });
}

type Info = { request: Request; params: Partial<Record<string, string | readonly string[]>> };

/** Applies the active scenario, expires holds and turns thrown errors into envelopes. */
export const mock =
  (resolve: (info: Info) => Response | Promise<Response>) =>
  async (info: Info): Promise<Response> => {
    const { delayMs, offline, error } = state.scenario;
    if (delayMs) await delay(delayMs);
    if (offline) return HttpResponse.error();
    try {
      if (error) {
        throw new MockError(error, error === 'RATE_LIMITED' ? { retryAfterSeconds: 30 } : undefined);
      }
      sweepHolds(new Date());
      return await resolve(info);
    } catch (thrown) {
      if (thrown instanceof MockError) return errorResponse(info.request, thrown);
      console.error('[mocks]', thrown);
      return errorResponse(info.request, new MockError('INTERNAL'));
    }
  };

/** Responds with data checked (and stripped) by its contract schema. */
export function json<S extends z.ZodType>(schema: S, data: z.input<S>, status = 200) {
  return HttpResponse.json(schema.parse(data) as JsonBodyType, {
    status,
    headers: { [REQUEST_ID_HEADER]: crypto.randomUUID() },
  });
}

export const noContent = () => new HttpResponse(null, { status: 204 });

export function validate<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw new MockError('VALIDATION', { issues: toValidationIssues(result.error) });
  return result.data;
}

export async function readBody<S extends z.ZodType>(request: Request, schema: S): Promise<z.output<S>> {
  const body: unknown = await request.json().catch(() => undefined);
  return validate(schema, body);
}

export const readQuery = <S extends z.ZodType>(request: Request, schema: S): z.output<S> =>
  validate(schema, Object.fromEntries(new URL(request.url).searchParams));

export function readIdempotencyKey(request: Request): string {
  const result = IdempotencyKeySchema.safeParse(request.headers.get(IDEMPOTENCY_KEY_HEADER));
  if (!result.success) throw invalid(IDEMPOTENCY_KEY_HEADER, 'idempotencyKey.invalid');
  return result.data;
}

export const currentUser = (): MockUser | undefined =>
  state.users.find((u) => u.user.id === state.sessionUserId);

export function requireUser(): MockUser {
  const user = currentUser();
  if (!user) throw new MockError('UNAUTHORIZED');
  return user;
}
