'use client';

import { useEffect, useState } from 'react';

import type { Locale } from '@/i18n/config';
import { localDigits } from '@/i18n/digits';

/** Seconds left until a server instant; null while there is no deadline or before the first tick. */
export function useDeadline(instant: string | null | undefined): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!instant) return;
    const tick = () => {
      setNow(Date.now());
    };
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [instant]);
  if (!instant || now === null) return null;
  return Math.max(0, Math.ceil((Date.parse(instant) - now) / 1000));
}

export function clockText(seconds: number, locale: Locale): string {
  return localDigits(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`, locale);
}
