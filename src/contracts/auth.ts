/**
 * Auth contract. Sessions are opaque random tokens in an httpOnly, Secure, SameSite=Lax cookie
 * (`SESSION_COOKIE`), stored hashed in Postgres; the browser never reads them. The UI only uses
 * the JSON bodies below. Mutations are protected by an Origin check (no CSRF token to send).
 *
 * POST /api/auth/signup  SignupRequest  -> 201 AuthResponse   (sets cookie) | VALIDATION | EMAIL_TAKEN | RATE_LIMITED
 * POST /api/auth/login   LoginRequest   -> 200 AuthResponse   (sets cookie) | VALIDATION | INVALID_CREDENTIALS | RATE_LIMITED
 * POST /api/auth/logout  (no body)      -> 204                (clears cookie, idempotent)
 * GET  /api/auth/me                     -> 200 MeResponse     ({ user: null } when logged out, never 401)
 */
import { z } from 'zod';

import { BdPhoneSchema, IdSchema, InstantSchema, LocaleSchema } from './common';
import { issue } from './issues';

export const SESSION_COOKIE = 'nokshi_session';

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128; // bounds Argon2 work per request
export const NAME_MAX = 80;
export const EMAIL_MAX = 254;

export const EmailSchema = z
  .string(issue('auth.email.required'))
  .trim()
  .min(1, issue('auth.email.required'))
  .max(EMAIL_MAX, issue('auth.email.tooLong'))
  .pipe(z.email(issue('auth.email.invalid')))
  .transform((email) => email.toLowerCase());

/** New passwords. Length only (NIST 800-63B); a breached-password check may be added server-side. */
export const NewPasswordSchema = z
  .string(issue('auth.password.required'))
  .min(1, issue('auth.password.required'))
  .min(PASSWORD_MIN, issue('auth.password.tooShort'))
  .max(PASSWORD_MAX, issue('auth.password.tooLong'));

const NameSchema = z
  .string(issue('auth.name.required'))
  .trim()
  .min(1, issue('auth.name.required'))
  .max(NAME_MAX, issue('auth.name.tooLong'));

export const SignupRequestSchema = z.object({
  email: EmailSchema,
  password: NewPasswordSchema,
  nameEn: NameSchema,
  /** Optional Bangla spelling of the name, shown on Bangla boarding passes. */
  nameBn: NameSchema.optional(),
  phone: BdPhoneSchema('auth.phone.invalid').optional(),
  locale: LocaleSchema.default('en'),
});
export type SignupRequest = z.input<typeof SignupRequestSchema>;

export const LoginRequestSchema = z.object({
  email: EmailSchema,
  // Login never reveals password rules: only "required" and the upper bound.
  password: z
    .string(issue('auth.password.required'))
    .min(1, issue('auth.password.required'))
    .max(PASSWORD_MAX, issue('auth.password.tooLong')),
});
export type LoginRequest = z.input<typeof LoginRequestSchema>;

export const UserSchema = z.object({
  id: IdSchema,
  email: z.email(),
  nameEn: z.string(),
  nameBn: z.string().nullable(),
  phone: z.string().nullable(),
  locale: LocaleSchema,
  createdAt: InstantSchema,
});
export type User = z.infer<typeof UserSchema>;

export const AuthResponseSchema = z.object({ user: UserSchema });
export type AuthResponse = z.infer<typeof AuthResponseSchema>;

export const MeResponseSchema = z.object({ user: UserSchema.nullable() });
export type MeResponse = z.infer<typeof MeResponseSchema>;
