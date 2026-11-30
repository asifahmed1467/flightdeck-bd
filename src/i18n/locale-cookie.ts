import { isLocale, LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, type Locale } from './config';

/** The Set-Cookie style string stored by the language switcher. */
export function localeCookieString(locale: Locale): string {
  return `${LOCALE_COOKIE}=${locale}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; samesite=lax`;
}

/** Reads the stored locale from a `document.cookie` style string. */
export function parseLocaleCookie(cookieHeader: string): Locale | null {
  for (const part of cookieHeader.split(';')) {
    const [name, value] = part.trim().split('=');
    if (name === LOCALE_COOKIE && isLocale(value)) return value;
  }
  return null;
}

/** Browser only: remembers the language choice on this device. */
export function writeLocaleCookie(locale: Locale): void {
  document.cookie = localeCookieString(locale);
}
