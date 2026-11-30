'use client';

import { useEffect, type ReactNode } from 'react';

import { useIsOffline } from '@/components/shell/offline-banner';
import { buttonClass } from '@/components/ui/button-styles';
import type { ApiFailure } from '@/features/api/client';
import { useCountdown } from '@/features/auth/use-countdown';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';

import { StatePanel } from './state-panel';

type Kind = 'offline' | 'rateLimited' | 'unavailable' | 'validation' | 'notFound' | 'departed' | 'generic';

function kindOf(failure: ApiFailure): Kind {
  if (failure.kind === 'offline') return 'offline';
  if (failure.kind === 'unavailable') return 'unavailable';
  switch (failure.code) {
    case 'RATE_LIMITED':
      return 'rateLimited';
    case 'UPSTREAM_UNAVAILABLE':
      return 'unavailable';
    case 'VALIDATION':
      return 'validation';
    case 'NOT_FOUND':
      return 'notFound';
    case 'FLIGHT_DEPARTED':
      return 'departed';
    default:
      return 'generic';
  }
}

const RETRYABLE: ReadonlySet<Kind> = new Set(['offline', 'rateLimited', 'unavailable', 'generic']);

/**
 * The designed state for a failed request: offline, busy (503), rate limited
 * (429, with a countdown), invalid input (400 with its issues) and the rest.
 * Retries by itself when the connection returns.
 */
export function FailurePanel({
  failure,
  onRetry,
  children,
}: {
  failure: ApiFailure;
  onRetry: () => void;
  children?: ReactNode;
}) {
  const { t, locale } = useI18n();
  const offline = useIsOffline();
  const [left, start] = useCountdown();
  const kind = kindOf(failure);
  const wait = failure.kind === 'api' ? (failure.retryAfterSeconds ?? 0) : 0;
  const copy = t.failures[kind];

  useEffect(() => {
    start(wait);
  }, [failure, wait, start]);

  useEffect(() => {
    if (kind !== 'offline') return;
    window.addEventListener('online', onRetry);
    return () => {
      window.removeEventListener('online', onRetry);
    };
  }, [kind, onRetry]);

  const known = t.failures.issues as Partial<Record<string, string>>;
  const messages =
    failure.kind === 'api' && kind === 'validation'
      ? [...new Set(failure.issues.map((i) => known[i.rule ?? ''] ?? t.failures.invalidField))]
      : [];
  const retryable = RETRYABLE.has(kind);
  const reference = failure.kind === 'offline' || !retryable ? undefined : failure.requestId;

  return (
    <div role="alert" data-failure={kind} className="flex flex-col gap-3">
      <StatePanel
        tone={kind === 'offline' ? 'offline' : kind === 'notFound' || kind === 'departed' ? 'empty' : 'error'}
        title={copy.title}
        body={messages.length > 0 ? messages.join(' ') : copy.body}
      >
        {retryable ? (
          <button
            type="button"
            onClick={onRetry}
            disabled={left > 0 || (kind === 'offline' && offline)}
            className={`${buttonClass('primary')} disabled:opacity-60`}
          >
            {left > 0 ? (
              <>
                <span aria-hidden="true">
                  {format(t.failures.retryIn, { seconds: localDigits(left, locale) })}
                </span>
                <span className="sr-only">{t.common.retry}</span>
              </>
            ) : (
              t.common.retry
            )}
          </button>
        ) : null}
        {children}
      </StatePanel>
      {reference ? (
        <p className="text-center text-small text-ink-muted">
          {format(t.states.error.reference, { digest: reference })}
        </p>
      ) : null}
    </div>
  );
}
