'use client';

import { useCallback, useEffect, useState } from 'react';

import { PaymentStatusResponseSchema, type PaymentStatusResponse } from '@/contracts/payment';
import { api, type ApiFailure } from '@/features/api/client';
import { useI18n } from '@/i18n/i18n-provider';

const FAST_POLLS = 10;
const MAX_POLLS = 40;

/** Polls until the server says the payment is final, backing off, then stops and says so. */
export function usePaymentStatus(pnr: string) {
  const { locale } = useI18n();
  const [round, setRound] = useState(0);
  const [state, setState] = useState<{
    round: number;
    status: PaymentStatusResponse | null;
    failure: ApiFailure | null;
    stalled: boolean;
  }>({ round: 0, status: null, failure: null, stalled: false });

  useEffect(() => {
    let live = true;
    let polls = 0;
    let status: PaymentStatusResponse | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      const result = await api(
        `/api/payments/status?pnr=${encodeURIComponent(pnr)}`,
        PaymentStatusResponseSchema,
        { locale },
      );
      if (!live) return;
      polls += 1;
      if (result.ok) status = result.data;
      const failure = result.ok ? null : result.failure;
      const hopeless = failure?.kind === 'api' && ['UNAUTHORIZED', 'NOT_FOUND'].includes(failure.code);
      const done = status?.final === true || hopeless;
      const stalled = !done && polls >= MAX_POLLS;
      setState({ round, status, failure, stalled });
      if (!done && !stalled) timer = setTimeout(() => void poll(), polls < FAST_POLLS ? 2000 : 5000);
    };
    void poll();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [pnr, round, locale]);

  const again = useCallback(() => {
    setRound((n) => n + 1);
  }, []);
  const current = state.round === round ? state : { status: null, failure: null, stalled: false };
  return { status: current.status, failure: current.failure, stalled: current.stalled, again };
}
