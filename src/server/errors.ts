import { ZodError } from 'zod';

import {
  ERROR_CODES as CONTRACT_ERROR_CODES,
  type ErrorCode,
  type ValidationIssue,
} from '@/contracts/errors';
import { isIssueKey } from '@/contracts/issues';

export type Locale = 'en' | 'bn';

type ErrorDefinition = { status: number; message: Record<Locale, string> };

/**
 * Every error the API can return. Messages are safe to show to users; they never contain
 * internal details. The code list is the contract (src/contracts/errors.ts); `satisfies`
 * makes a missing or extra code a type error.
 */
export const ERROR_DEFINITIONS = {
  SEAT_TAKEN: {
    status: 409,
    message: {
      en: 'Sorry, someone just took this seat. Please pick another one.',
      bn: 'দুঃখিত, এই আসনটি এইমাত্র অন্য কেউ নিয়েছেন। অনুগ্রহ করে অন্য একটি আসন বেছে নিন।',
    },
  },
  HOLD_EXPIRED: {
    status: 410,
    message: {
      en: 'Your seat hold has expired. Please choose your seat again.',
      bn: 'আপনার আসন ধরে রাখার সময় শেষ হয়েছে। অনুগ্রহ করে আবার আসন বেছে নিন।',
    },
  },
  PAYMENT_FAILED: {
    status: 402,
    message: {
      en: 'The payment did not go through. You have not been charged.',
      bn: 'পেমেন্ট সম্পন্ন হয়নি। আপনার কাছ থেকে কোনো টাকা কাটা হয়নি।',
    },
  },
  PAYMENT_AMOUNT_MISMATCH: {
    status: 422,
    message: {
      en: 'We could not verify this payment. Our team will review it and contact you.',
      bn: 'আমরা এই পেমেন্টটি যাচাই করতে পারিনি। আমাদের টিম এটি পর্যালোচনা করে আপনার সাথে যোগাযোগ করবে।',
    },
  },
  FLIGHT_DEPARTED: {
    status: 409,
    message: {
      en: 'This flight has already departed or closed for booking.',
      bn: 'এই ফ্লাইটটি ইতিমধ্যে ছেড়ে গেছে অথবা বুকিং বন্ধ হয়ে গেছে।',
    },
  },
  VALIDATION: {
    status: 400,
    message: {
      en: 'Some of the information is missing or not valid. Please check and try again.',
      bn: 'কিছু তথ্য অনুপস্থিত বা সঠিক নয়। অনুগ্রহ করে যাচাই করে আবার চেষ্টা করুন।',
    },
  },
  RATE_LIMITED: {
    status: 429,
    message: {
      en: 'Too many attempts. Please wait a moment and try again.',
      bn: 'অনেকবার চেষ্টা করা হয়েছে। অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।',
    },
  },
  UNAUTHORIZED: {
    status: 401,
    message: {
      en: 'Please log in to continue.',
      bn: 'চালিয়ে যেতে অনুগ্রহ করে লগ ইন করুন।',
    },
  },
  FORBIDDEN: {
    status: 403,
    message: {
      en: 'You do not have permission to do this.',
      bn: 'এই কাজটি করার অনুমতি আপনার নেই।',
    },
  },
  NOT_FOUND: {
    status: 404,
    message: {
      en: 'We could not find what you were looking for.',
      bn: 'আপনি যা খুঁজছেন তা আমরা খুঁজে পাইনি।',
    },
  },
  UPSTREAM_UNAVAILABLE: {
    status: 503,
    message: {
      en: 'A service we depend on is not responding. Please try again shortly.',
      bn: 'একটি সংশ্লিষ্ট সেবা সাড়া দিচ্ছে না। অনুগ্রহ করে একটু পরে আবার চেষ্টা করুন।',
    },
  },
  INTERNAL: {
    status: 500,
    message: {
      en: 'Something went wrong on our side. Please try again.',
      bn: 'আমাদের দিকে একটি সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
    },
  },
  EMAIL_TAKEN: {
    status: 409,
    message: {
      en: 'An account with this email already exists. Try logging in instead.',
      bn: 'এই ইমেইল দিয়ে ইতিমধ্যে একটি অ্যাকাউন্ট আছে। এর বদলে লগ ইন করে দেখুন।',
    },
  },
  INVALID_CREDENTIALS: {
    status: 401,
    message: {
      en: 'The email or password is incorrect.',
      bn: 'ইমেইল বা পাসওয়ার্ড সঠিক নয়।',
    },
  },
  HOLD_LIMIT_REACHED: {
    status: 409,
    message: {
      en: 'You are already holding seats on two bookings. Finish or release one first.',
      bn: 'আপনি ইতিমধ্যে দুটি বুকিংয়ের আসন ধরে রেখেছেন। আগে একটি সম্পন্ন বা ছেড়ে দিন।',
    },
  },
  IDEMPOTENCY_CONFLICT: {
    status: 409,
    message: {
      en: 'This request was already sent with different details. Please start again.',
      bn: 'এই অনুরোধটি আগে ভিন্ন তথ্য দিয়ে পাঠানো হয়েছে। অনুগ্রহ করে আবার শুরু করুন।',
    },
  },
  INVALID_STATE: {
    status: 409,
    message: {
      en: 'This booking can no longer be changed this way.',
      bn: 'এই বুকিংটি এখন আর এভাবে পরিবর্তন করা যাবে না।',
    },
  },
} as const satisfies Record<ErrorCode, ErrorDefinition>;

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
    // Paths, issue codes and stable rule keys only: echoing input values could leak personal data.
    const issues = error.issues.map((issue): ValidationIssue => ({
      path: issue.path.map(String).join('.'),
      code: issue.code,
      ...(isIssueKey(issue.message) ? { rule: issue.message } : {}),
    }));
    return new AppError('VALIDATION', { details: { issues }, cause: error });
  }
  return new AppError('INTERNAL', { cause: error });
}
