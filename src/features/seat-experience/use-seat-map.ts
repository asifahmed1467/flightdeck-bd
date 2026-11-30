'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { SeatMapResponseSchema, type SeatMapResponse } from '@/contracts/seat-map';
import { api, type ApiFailure } from '@/features/api/client';
import { useI18n } from '@/i18n/i18n-provider';

export const POLL_MS = 5000;

/**
 * The seat map, kept live by polling every few seconds while the page is
 * visible, and on focus, return and reconnect. A failed refresh keeps the last
 * map and reports `failure` beside it. (Realtime push can replace the timer.)
 */
export function useSeatMap(flightId: string) {
  const { locale } = useI18n();
  const [data, setData] = useState<SeatMapResponse | null>(null);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const latest = useRef(0);
  const busy = useRef(false);
  const pausedUntil = useRef(0);

  const refresh = useCallback(async () => {
    const ticket = ++latest.current;
    busy.current = true;
    const result = await api(`/api/flights/${encodeURIComponent(flightId)}/seats`, SeatMapResponseSchema, {
      locale,
    });
    // Only the newest request may answer.
    if (ticket !== latest.current) return;
    busy.current = false;
    if (result.ok) {
      setData(result.data);
      setFailure(null);
    } else {
      const wait = result.failure.kind === 'api' ? (result.failure.retryAfterSeconds ?? 0) : 0;
      pausedUntil.current = Date.now() + wait * 1000;
      setFailure(result.failure);
    }
  }, [flightId, locale]);

  useEffect(() => {
    const poll = () => {
      if (document.visibilityState !== 'visible' || busy.current) return;
      if (Date.now() < pausedUntil.current) return;
      void refresh();
    };
    void refresh();
    const timer = setInterval(poll, POLL_MS);
    window.addEventListener('focus', poll);
    window.addEventListener('online', poll);
    document.addEventListener('visibilitychange', poll);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', poll);
      window.removeEventListener('online', poll);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [refresh]);

  return { data, failure, refresh };
}
