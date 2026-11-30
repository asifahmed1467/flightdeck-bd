import { cookies, headers } from 'next/headers';

import { isLocale, LOCALE_COOKIE, negotiateLocale, type Locale } from './config';
import type { Dictionary } from './dictionary';
import { getDictionary } from './get-dictionary';

/**
 * Server-only (uses next/headers): resolves the request locale.
 * 1. the `NEXT_LOCALE` cookie set by the language switcher,
 * 2. otherwise the browser's Accept-Language header,
 * 3. otherwise English.
 */
export async function getLocale(): Promise<Locale> {
  const fromCookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(fromCookie)) return fromCookie;
  return negotiateLocale((await headers()).get('accept-language'));
}

export async function getI18n(): Promise<{ locale: Locale; t: Dictionary }> {
  const locale = await getLocale();
  return { locale, t: getDictionary(locale) };
}
