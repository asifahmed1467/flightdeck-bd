'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { HOLD_TTL_SECONDS, HoldSchema, HoldsResponseSchema, type Hold } from '@/contracts/hold';
import { api, type ApiFailure } from '@/features/api/client';
import { useI18n } from '@/i18n/i18n-provider';

import { sameSeats } from './selection-model';

export const heldSeatNos = (hold: Hold | null) => hold?.seats.map((s) => s.seatNo) ?? [];

/** Failures after which the same request, with the same key, is safe to send again. */
function isRetriable(failure: ApiFailure): boolean {
  if (failure.kind !== 'api') return true;
  return ['UPSTREAM_UNAVAILABLE', 'RATE_LIMITED', 'INTERNAL'].includes(failure.code);
}

const secondsUntil = (instant: string, now: number) =>
  Math.min(HOLD_TTL_SECONDS, Math.max(0, Math.ceil((Date.parse(instant) - now) / 1000)));

/**
 * The seat hold for one flight. Each new selection gets its own
 * Idempotency-Key; only retries of that selection reuse it. The old hold is
 * deleted before a new one is made.
 */
export function useHold(flightId: string, onChanged: () => void) {
  const { locale } = useI18n();
  const [hold, setHold] = useState<Hold | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [expired, setExpired] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const attempt = useRef<{ seats: string[]; key: string } | null>(null);
  const working = useRef(false);

  // Come back to a hold made earlier (reload, return from login).
  useEffect(() => {
    let live = true;
    void api('/api/holds', HoldsResponseSchema, { locale }).then((result) => {
      if (!live || !result.ok || working.current) return;
      const mine = result.data.holds.filter((h) => h.flightId === flightId).at(-1);
      if (mine && Date.parse(mine.expiresAt) > Date.now()) {
        setNow(Date.now());
        setHold(mine);
      }
    });
    return () => {
      live = false;
    };
  }, [flightId, locale]);

  const expiresAt = hold?.expiresAt;
  useEffect(() => {
    if (!expiresAt) return;
    const timer = setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (Date.parse(expiresAt) <= time) {
        setHold(null);
        setExpired(true);
        onChanged();
      }
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [expiresAt, onChanged]);

  const remove = useCallback(
    async (holdId: string) => {
      const result = await api(`/api/holds/${encodeURIComponent(holdId)}`, null, {
        locale,
        method: 'DELETE',
      });
      return result.ok ? null : result.failure;
    },
    [locale],
  );

  /** Runs one hold operation at a time. */
  const exclusively = useCallback(async (work: () => Promise<void>) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setFailure(null);
    setExpired(false);
    try {
      await work();
    } finally {
      working.current = false;
      setBusy(false);
    }
  }, []);

  /** Resolves with the failure, or null on success. */
  const create = useCallback(
    async (seatNos: string[]) => {
      let outcome: ApiFailure | null = null;
      await exclusively(async () => {
        if (hold) {
          outcome = await remove(hold.holdId);
          if (outcome) {
            setFailure(outcome);
            return;
          }
          setHold(null);
        }
        if (!attempt.current || !sameSeats(attempt.current.seats, seatNos)) {
          attempt.current = { seats: [...seatNos], key: crypto.randomUUID() };
        }
        // A retry must send the identical body, so reuse the stored seat order.
        const result = await api('/api/holds', HoldSchema, {
          locale,
          method: 'POST',
          body: { flightId, seatNos: attempt.current.seats },
          idempotencyKey: attempt.current.key,
        });
        if (result.ok) {
          attempt.current = null;
          setNow(Date.now());
          setHold(result.data);
        } else {
          if (!isRetriable(result.failure)) attempt.current = null;
          outcome = result.failure;
          setFailure(result.failure);
        }
        onChanged();
      });
      return outcome as ApiFailure | null;
    },
    [exclusively, flightId, hold, locale, onChanged, remove],
  );

  /** Frees every hold of this user, e.g. after HOLD_LIMIT_REACHED. */
  const releaseAll = useCallback(
    () =>
      exclusively(async () => {
        const result = await api('/api/holds', HoldsResponseSchema, { locale });
        if (!result.ok) {
          setFailure(result.failure);
          return;
        }
        for (const other of result.data.holds) {
          const failed = await remove(other.holdId);
          if (failed) {
            setFailure(failed);
            return;
          }
        }
        attempt.current = null;
        setHold(null);
        onChanged();
      }),
    [exclusively, locale, onChanged, remove],
  );

  const clearFailure = useCallback(() => {
    setFailure(null);
  }, []);

  return {
    hold,
    busy,
    failure,
    expired,
    secondsLeft: hold ? secondsUntil(hold.expiresAt, now) : 0,
    create,
    releaseAll,
    clearFailure,
  };
}

export type HoldState = ReturnType<typeof useHold>;
