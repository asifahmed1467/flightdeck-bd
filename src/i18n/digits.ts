import { toBanglaDigits } from '@/lib/numerals';

import type { Locale } from './config';

/** Digits in the reader's numerals (letters stay as they are). */
export function localDigits(value: string | number, locale: Locale): string {
  return locale === 'bn' ? toBanglaDigits(String(value)) : String(value);
}
