'use client';

import Link from 'next/link';

import type { ApiFailure } from '@/features/api/client';
import { format } from '@/i18n/dictionary';
import { useI18n } from '@/i18n/i18n-provider';
import { toBanglaDigits } from '@/lib/numerals';

import type { AuthMode } from './validate';

/** The designed state for every way signing in or up can fail. */
export function FailureNotice({
  failure,
  mode,
  secondsLeft,
}: {
  failure: ApiFailure;
  mode: AuthMode;
  secondsLeft: number;
}) {
  const { t, locale } = useI18n();
  const copy = t.auth.failures;

  let kind: keyof typeof copy = 'unavailable';
  if (failure.kind === 'offline') kind = 'offline';
  else if (failure.kind === 'api') {
    if (failure.code === 'EMAIL_TAKEN') kind = 'emailTaken';
    else if (failure.code === 'INVALID_CREDENTIALS') kind = 'credentials';
    else if (failure.code === 'RATE_LIMITED') kind = 'rateLimited';
    else if (failure.code === 'VALIDATION') kind = 'validation';
    else if (failure.code === 'FORBIDDEN') kind = 'forbidden';
  }

  const seconds = locale === 'bn' ? toBanglaDigits(String(secondsLeft)) : String(secondsLeft);
  const waiting = kind === 'rateLimited' && secondsLeft > 0;
  const reference = failure.kind !== 'offline' && kind === 'unavailable' ? failure.requestId : undefined;

  return (
    <div
      role="alert"
      data-failure={kind}
      className={`flex flex-col gap-1 rounded-control border-2 bg-surface-raised px-4 py-3 ${
        kind === 'offline' || kind === 'rateLimited' ? 'border-warning' : 'border-danger'
      }`}
    >
      <p className="font-semibold">{copy[kind].title}</p>
      {kind === 'rateLimited' ? (
        <>
          {/* The ticking number is visual only, so it is not re-announced every second. */}
          <p aria-hidden="true" className="text-small">
            {waiting ? format(copy.rateLimited.wait, { seconds }) : copy.rateLimited.ready}
          </p>
          <p className="sr-only">{copy.rateLimited.body}</p>
        </>
      ) : (
        <p className="text-small">{copy[kind].body}</p>
      )}
      {kind === 'emailTaken' && mode === 'signup' ? (
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center font-semibold text-primary underline"
        >
          {copy.emailTaken.action}
        </Link>
      ) : null}
      {reference ? (
        <p className="text-small text-ink-muted">{format(t.states.error.reference, { digest: reference })}</p>
      ) : null}
    </div>
  );
}
