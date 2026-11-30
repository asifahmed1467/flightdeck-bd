/**
 * Stable validation issue keys. Contracts attach them as the Zod issue `message`, so the same
 * schema gives the UI (safeParse) and the API (VALIDATION details `issues[].rule`) one key per
 * rule. Copy lives in the en/bn dictionaries under these exact keys; never show `message` raw.
 */
export const ISSUE_KEYS = [
  'auth.email.required',
  'auth.email.invalid',
  'auth.email.tooLong',
  'auth.password.required',
  'auth.password.tooShort',
  'auth.password.tooLong',
  'auth.name.required',
  'auth.name.tooLong',
  'auth.phone.invalid',
  'search.airport.invalid',
  'search.airport.same',
  'search.date.invalid',
  'search.adults.min',
  'search.passengers.max',
  'search.infants.perAdult',
  'passenger.fullName.required',
  'passenger.fullName.tooLong',
  'passenger.dob.invalid',
  'passenger.document.invalid',
  'passenger.count.max',
  'contact.phone.invalid',
  'contact.email.invalid',
  'seat.seatNo.invalid',
  'hold.seats.min',
  'hold.seats.max',
  'idempotencyKey.invalid',
  'promo.code.invalid',
] as const;

export type IssueKey = (typeof ISSUE_KEYS)[number];

const KEY_SET: ReadonlySet<string> = new Set(ISSUE_KEYS);

export function isIssueKey(value: string): value is IssueKey {
  return KEY_SET.has(value);
}

/** Zod `error` param for a stable key: `z.string().min(8, issue('auth.password.tooShort'))`. */
export const issue = (key: IssueKey) => ({ error: key });
