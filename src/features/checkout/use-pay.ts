'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';

import { InitPaymentResponseSchema } from '@/contracts/payment';
import { publicEnv } from '@/env.public';
import { api, type ApiFailure } from '@/features/api/client';
import { useI18n } from '@/i18n/i18n-provider';

/** Starts one payment attempt (a new Idempotency-Key each time) and leaves for the provider. */
export function usePay(onStarted?: () => void) {
  const { locale } = useI18n();
  const router = useRouter();
  const [paying, setPaying] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const working = useRef(false);

  const pay = useCallback(
    async (pnr: string) => {
      if (working.current) return;
      working.current = true;
      setPaying(true);
      setFailure(null);
      const result = await api('/api/payments/init', InitPaymentResponseSchema, {
        locale,
        method: 'POST',
        body: { pnr },
        idempotencyKey: crypto.randomUUID(),
      });
      if (!result.ok) {
        working.current = false;
        setPaying(false);
        setFailure(result.failure);
        return;
      }
      if (publicEnv.apiMocking) {
        // The mock provider page does not exist; return the way the gateway would.
        working.current = false;
        setPaying(false);
        onStarted?.();
        router.push(`/book/result?pnr=${encodeURIComponent(pnr)}&outcome=success`);
      } else {
        window.location.assign(result.data.redirectUrl);
      }
    },
    [locale, onStarted, router],
  );

  return { pay, paying, failure };
}
