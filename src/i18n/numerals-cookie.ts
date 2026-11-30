/** The numerals choice, kept in the cookie the profile API also sets. */
import { NUMERALS_COOKIE } from '@/contracts/profile';

import { LOCALE_COOKIE_MAX_AGE } from './config';

const listeners = new Set<() => void>();

export function subscribeNumerals(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function wantsLatinDigits(): boolean {
  return document.cookie.split(';').some((part) => part.trim() === `${NUMERALS_COOKIE}=latn`);
}

export function writeNumerals(value: 'bn' | 'latn'): void {
  document.cookie = `${NUMERALS_COOKIE}=${value}; path=/; max-age=${String(LOCALE_COOKIE_MAX_AGE)}; samesite=lax`;
  for (const listener of listeners) listener();
}
