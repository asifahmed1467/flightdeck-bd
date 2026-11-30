import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { AppError, ERROR_CODES, ERROR_DEFINITIONS, isAppError, toAppError } from './errors';

describe('AppError', () => {
  it('covers every PLAN.md §5 error code', () => {
    for (const code of [
      'SEAT_TAKEN',
      'HOLD_EXPIRED',
      'PAYMENT_FAILED',
      'PAYMENT_AMOUNT_MISMATCH',
      'FLIGHT_DEPARTED',
      'VALIDATION',
      'RATE_LIMITED',
      'UNAUTHORIZED',
      'NOT_FOUND',
      'UPSTREAM_UNAVAILABLE',
      'INTERNAL',
    ]) {
      expect(ERROR_CODES).toContain(code);
    }
  });

  it('has an HTTP status and non-empty English and Bangla messages for every code', () => {
    for (const code of ERROR_CODES) {
      const def = ERROR_DEFINITIONS[code];
      expect(def.status).toBeGreaterThanOrEqual(400);
      expect(def.status).toBeLessThan(600);
      expect(def.message.en.length).toBeGreaterThan(0);
      expect(def.message.bn).toMatch(/[ঀ-৿]/);
    }
  });

  it('maps codes to the expected statuses', () => {
    expect(new AppError('SEAT_TAKEN').status).toBe(409);
    expect(new AppError('VALIDATION').status).toBe(400);
    expect(new AppError('UNAUTHORIZED').status).toBe(401);
    expect(new AppError('NOT_FOUND').status).toBe(404);
    expect(new AppError('RATE_LIMITED').status).toBe(429);
    expect(new AppError('UPSTREAM_UNAVAILABLE').status).toBe(503);
    expect(new AppError('INTERNAL').status).toBe(500);
  });

  it('keeps the internal reason out of the safe message', () => {
    const err = new AppError('PAYMENT_AMOUNT_MISMATCH', {
      cause: new Error('ipn amount 100 != 200'),
      details: { bookingId: 'b1' },
    });
    expect(err.message).toBe('PAYMENT_AMOUNT_MISMATCH');
    expect(err.safeMessage('en')).toBe(ERROR_DEFINITIONS.PAYMENT_AMOUNT_MISMATCH.message.en);
    expect(err.safeMessage('bn')).toBe(ERROR_DEFINITIONS.PAYMENT_AMOUNT_MISMATCH.message.bn);
    expect(err.details).toEqual({ bookingId: 'b1' });
    expect(err.cause).toBeInstanceOf(Error);
  });

  it('is detected by isAppError', () => {
    expect(isAppError(new AppError('NOT_FOUND'))).toBe(true);
    expect(isAppError(new Error('x'))).toBe(false);
    expect(isAppError('NOT_FOUND')).toBe(false);
  });
});

describe('toAppError', () => {
  it('returns AppError unchanged', () => {
    const err = new AppError('SEAT_TAKEN');
    expect(toAppError(err)).toBe(err);
  });

  it('turns a ZodError into VALIDATION with field paths but no input values', () => {
    const result = z.object({ pax: z.number().int().max(9) }).safeParse({ pax: 12 });
    expect(result.success).toBe(false);
    if (result.success) return;
    const err = toAppError(result.error);
    expect(err.code).toBe('VALIDATION');
    expect(err.details).toEqual({ issues: [{ path: 'pax', code: 'too_big' }] });
    expect(JSON.stringify(err.details)).not.toContain('12');
  });

  it('turns anything else into INTERNAL and keeps the original as cause', () => {
    const original = new Error('connection string postgres://secret');
    const err = toAppError(original);
    expect(err.code).toBe('INTERNAL');
    expect(err.cause).toBe(original);
    expect(err.details).toBeUndefined();
  });
});
