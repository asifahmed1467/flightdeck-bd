import { ZodError } from 'zod';

export type Locale = 'en' | 'bn';

type ErrorDefinition = { status: number; message: Record<Locale, string> };

/**
 * Every error the API can return. Messages are safe to show to users; they never contain
 * internal details. PLAN.md §5 codes plus FORBIDDEN (CSRF / ownership checks).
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
} as const satisfies Record<string, ErrorDefinition>;

export type ErrorCode = keyof typeof ERROR_DEFINITIONS;
export const ERROR_CODES = Object.keys(ERROR_DEFINITIONS) as ErrorCode[];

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
    // Paths and issue codes only: echoing input values could leak personal data.
    const issues = error.issues.map((issue) => ({
      path: issue.path.map(String).join('.'),
      code: issue.code,
    }));
    return new AppError('VALIDATION', { details: { issues }, cause: error });
  }
  return new AppError('INTERNAL', { cause: error });
}
