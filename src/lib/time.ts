// Time helpers. Store UTC; display Asia/Dhaka. Shared by client and server: no server imports.
import { preferredDigits } from './numerals';

export const DHAKA_TIME_ZONE = 'Asia/Dhaka';

export type TimeLocale = 'en' | 'bn';
export type DateInput = Date | string | number;

const INTL_LOCALE: Record<TimeLocale, string> = { en: 'en-GB', bn: 'bn-BD' };
const NUMBERING: Record<TimeLocale, string> = { en: 'latn', bn: 'beng' };

function toDate(input: DateInput): Date {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) throw new RangeError(`Invalid date: ${String(input)}`);
  return date;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(locale: TimeLocale, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let fmt = formatters.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
      ...options,
      timeZone: DHAKA_TIME_ZONE,
      numberingSystem: NUMBERING[locale],
    });
    formatters.set(key, fmt);
  }
  return fmt;
}

const TIME: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
const DATE: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
};

/** `14:05` (24-hour, Dhaka time). */
export function formatDhakaTime(input: DateInput, locale: TimeLocale = 'en'): string {
  return preferredDigits(formatter(locale, TIME).format(toDate(input)));
}

/** `Mon, 30 Nov 2026` on the Dhaka calendar day. */
export function formatDhakaDate(input: DateInput, locale: TimeLocale = 'en'): string {
  return preferredDigits(formatter(locale, DATE).format(toDate(input)));
}

/** `Mon, 30 Nov 2026, 14:05`. */
export function formatDhakaDateTime(input: DateInput, locale: TimeLocale = 'en'): string {
  return `${formatDhakaDate(input, locale)}, ${formatDhakaTime(input, locale)}`;
}

export type DhakaParts = {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number; // 0-23
  minute: number;
  weekday: number; // 0 = Sunday
};

const PARTS = new Intl.DateTimeFormat('en-US', {
  timeZone: DHAKA_TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  weekday: 'short',
  hourCycle: 'h23',
  numberingSystem: 'latn',
});
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Calendar fields of an instant as seen in Dhaka. */
export function dhakaParts(input: DateInput): DhakaParts {
  const parts = Object.fromEntries(PARTS.formatToParts(toDate(input)).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    weekday: WEEKDAYS.indexOf(parts.weekday ?? ''),
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** `YYYY-MM-DD` of the Dhaka calendar day (fare calendar keys, grouping). */
export function dhakaDateKey(input: DateInput): string {
  const { year, month, day } = dhakaParts(input);
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** UTC instant of 00:00 Dhaka time on the given `YYYY-MM-DD` day. */
export function dhakaDayStartUtc(dateKey: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) throw new RangeError(`Expected YYYY-MM-DD, got ${dateKey}`);
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const guess = Date.UTC(year, month - 1, day);
  const check = new Date(guess);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new RangeError(`Not a calendar date: ${dateKey}`);
  }
  // Offset of Dhaka from UTC at that moment, derived from tz data rather than hard-coded.
  const p = dhakaParts(guess);
  const offsetMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - guess;
  return new Date(guess - offsetMs);
}
