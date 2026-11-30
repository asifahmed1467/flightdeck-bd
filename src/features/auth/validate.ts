/** Client-side validation with the contract schemas, reported as stable issue keys. */
import type { z } from 'zod';

import { LoginRequestSchema, SignupRequestSchema } from '@/contracts/auth';
import type { ValidationIssue } from '@/contracts/errors';
import { isIssueKey, type IssueKey } from '@/contracts/issues';
import type { Locale } from '@/i18n/config';

export type AuthMode = 'login' | 'signup';
export type FieldName = 'nameEn' | 'nameBn' | 'email' | 'phone' | 'password';
export type Values = Record<FieldName, string>;
/** `invalid` covers rules without their own message; `emailTaken` comes from the server. */
export type FieldErrors = Partial<Record<FieldName, IssueKey | 'invalid' | 'emailTaken'>>;

export const fieldsFor: Record<AuthMode, readonly FieldName[]> = {
  login: ['email', 'password'],
  signup: ['nameEn', 'nameBn', 'email', 'phone', 'password'],
};

export const emptyValues: Values = { nameEn: '', nameBn: '', email: '', phone: '', password: '' };

/** Server or client issues -> one message key per field (the first wins). */
export function fieldErrors(mode: AuthMode, issues: readonly ValidationIssue[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const { path, rule } of issues) {
    const field = fieldsFor[mode].find((name) => name === path);
    if (field) errors[field] ??= rule ?? 'invalid';
  }
  return errors;
}

/** Bangla numerals typed on a Bangla keyboard are accepted. */
const asciiDigits = (text: string) =>
  text.replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - '০'.charCodeAt(0)));

type Checked = { ok: true; body: unknown } | { ok: false; errors: FieldErrors };

/** The request body as typed (the server normalises it again), or the field errors. */
export function checkForm(mode: AuthMode, values: Values, locale: Locale): Checked {
  const body =
    mode === 'login'
      ? { email: values.email, password: values.password }
      : {
          email: values.email,
          password: values.password,
          nameEn: values.nameEn,
          // Blank optional fields are left out, not sent as "".
          nameBn: values.nameBn.trim() || undefined,
          phone: asciiDigits(values.phone.trim()) || undefined,
          locale,
        };
  const schema: z.ZodType = mode === 'login' ? LoginRequestSchema : SignupRequestSchema;
  const result = schema.safeParse(body);
  if (result.success) return { ok: true, body };
  const issues = result.error.issues.map((issue) => ({
    path: issue.path.map(String).join('.'),
    code: issue.code,
    rule: isIssueKey(issue.message) ? issue.message : undefined,
  }));
  return { ok: false, errors: fieldErrors(mode, issues) };
}
