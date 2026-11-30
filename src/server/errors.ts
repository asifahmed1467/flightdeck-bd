import { ZodError } from 'zod';

import { ERROR_CODES as CONTRACT_ERROR_CODES, type ErrorCode } from '@/contracts/errors';
import { ERROR_DEFINITIONS, toValidationIssues, type Locale } from '@/lib/error-definitions';

import { EnvError } from '../env';

export { ERROR_DEFINITIONS, type Locale };

export type { ErrorCode };
export const ERROR_CODES: readonly ErrorCode[] = CONTRACT_ERROR_CODES;

/** Details are returned to the client: keep them free of secrets and personal data. */
export type ErrorDetails = Record<string, unknown>;

export type AppErrorOptions = {
  details?: ErrorDetails;
  cause?: unknown;
  /** Sent as the Retry-After header (RATE_LIMITED, UPSTREAM_UNAVAILABLE). */
  retryAfterSeconds?: number;
};

export class AppError extends Error {
  override readonly name = 'AppError';
  readonly code: ErrorCode;
  readonly status: number;
  readonly details: ErrorDetails | undefined;
  readonly retryAfterSeconds: number | undefined;

  constructor(code: ErrorCode, options: AppErrorOptions = {}) {
    // The Error message is only the code: internal reasons belong in `cause`.
    super(code, options.cause === undefined ? undefined : { cause: options.cause });
    this.code = code;
    this.status = ERROR_DEFINITIONS[code].status;
    this.details = options.details;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }

  safeMessage(locale: Locale): string {
    return ERROR_DEFINITIONS[this.code].message[locale];
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

/** Normalises anything thrown into an AppError. Unknown errors become INTERNAL. */
export function toAppError(error: unknown): AppError {
  if (isAppError(error)) return error;
  if (error instanceof ZodError) {
    const issues = toValidationIssues(error);
    return new AppError('VALIDATION', { details: { issues }, cause: error });
  }
  // A feature whose credentials are not configured is unavailable, not broken.
  if (error instanceof EnvError) return new AppError('UPSTREAM_UNAVAILABLE', { cause: error });
  return new AppError('INTERNAL', { cause: error });
}
