'use client';

import { createContext, Fragment, use, useSyncExternalStore, type ReactNode } from 'react';

import { setLatinDigits } from '@/lib/numerals';

import type { Locale } from './config';
import type { Dictionary } from './dictionary';
import { subscribeNumerals, wantsLatinDigits } from './numerals-cookie';

interface I18nValue {
  locale: Locale;
  t: Dictionary;
}

const I18nContext = createContext<I18nValue | null>(null);

/**
 * Makes the active locale's dictionary available to Client Components. The server passes it in,
 * so the browser never downloads the other language.
 */
export function I18nProvider({ locale, t, children }: I18nValue & { children: ReactNode }) {
  // False during server rendering and hydration, then the reader's choice.
  const latin = useSyncExternalStore(subscribeNumerals, wantsLatinDigits, () => false);
  if (typeof window !== 'undefined') setLatinDigits(latin);
  return (
    <I18nContext value={{ locale, t }}>
      {/* A new key redraws every number when the choice changes. */}
      <Fragment key={latin ? 'latn' : 'bn'}>{children}</Fragment>
    </I18nContext>
  );
}

export function useI18n(): I18nValue {
  const value = use(I18nContext);
  if (!value) throw new Error('useI18n must be used inside <I18nProvider>');
  return value;
}
