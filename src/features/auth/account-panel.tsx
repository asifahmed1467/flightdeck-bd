'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { StatePanel } from '@/components/states/state-panel';
import { StitchProgress } from '@/components/states/stitch-progress';
import { buttonClass } from '@/components/ui/button-styles';
import { MeResponseSchema, type User } from '@/contracts/auth';
import { api, type ApiFailure } from '@/features/api/client';
import { forgetPass } from '@/features/boarding-pass/pass-store';
import { useI18n } from '@/i18n/i18n-provider';

import { displayName } from './display-name';
import { LOGOUT_EVENT } from './logout-event';

type Session =
  { status: 'loading' } | { status: 'failed'; failure: ApiFailure } | { status: 'ready'; user: User | null };

/** The account block on Profile: who is signed in, or how to sign in. */
export function AccountPanel() {
  const { t, locale } = useI18n();
  const copy = t.auth.account;
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [leaving, setLeaving] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const [loggedOut, setLoggedOut] = useState(false);

  const fetchSession = useCallback(async (): Promise<Session> => {
    const result = await api('/api/auth/me', MeResponseSchema, { locale });
    return result.ok
      ? { status: 'ready', user: result.data.user }
      : { status: 'failed', failure: result.failure };
  }, [locale]);

  useEffect(() => {
    let current = true;
    void fetchSession().then((next) => {
      if (current) setSession(next);
    });
    return () => {
      current = false;
    };
  }, [fetchSession]);

  // A lost connection heals itself.
  const wasOffline = session.status === 'failed' && session.failure.kind === 'offline';
  useEffect(() => {
    if (!wasOffline) return;
    const retry = () => {
      void fetchSession().then(setSession);
    };
    window.addEventListener('online', retry);
    return () => {
      window.removeEventListener('online', retry);
    };
  }, [wasOffline, fetchSession]);

  async function logout() {
    setLeaving(true);
    setLogoutFailed(false);
    const result = await api('/api/auth/logout', null, { method: 'POST', locale });
    setLeaving(false);
    if (result.ok) {
      forgetPass();
      window.dispatchEvent(new Event(LOGOUT_EVENT));
      setLoggedOut(true);
      setSession({ status: 'ready', user: null });
    } else {
      setLogoutFailed(true);
    }
  }

  if (session.status === 'loading') {
    return (
      <div className="rounded-card border border-line bg-surface-raised px-6 py-10">
        <StitchProgress label={copy.loading} />
      </div>
    );
  }

  if (session.status === 'failed') {
    const offline = session.failure.kind === 'offline';
    const state = offline ? t.states.offline : copy.error;
    return (
      <StatePanel tone={offline ? 'offline' : 'error'} title={state.title} body={state.body}>
        <button
          type="button"
          className={buttonClass('primary')}
          onClick={() => {
            setSession({ status: 'loading' });
            void fetchSession().then(setSession);
          }}
        >
          {t.common.retry}
        </button>
      </StatePanel>
    );
  }

  const { user } = session;

  if (!user) {
    return (
      <>
        <p role="status" className={loggedOut ? 'font-semibold text-success' : 'sr-only'}>
          {loggedOut ? copy.loggedOut : ''}
        </p>
        <StatePanel tone="empty" title={copy.signedOutTitle} body={copy.signedOutBody}>
          <Link href="/login" className={buttonClass('primary')}>
            {t.auth.login.submit}
          </Link>
          <Link href="/signup" className={buttonClass('secondary')}>
            {t.auth.signup.submit}
          </Link>
        </StatePanel>
      </>
    );
  }

  return (
    <section
      aria-labelledby="account-name"
      data-testid="account"
      className="stitch-frame flex flex-col gap-4 rounded-card border border-line bg-surface-raised p-6"
    >
      <div className="flex flex-col gap-1 px-1">
        <p className="text-small font-semibold text-success">{copy.signedIn}</p>
        <h2 id="account-name" className="text-title font-semibold">
          {displayName(user, locale)}
        </h2>
      </div>
      <dl className="flex flex-col gap-3 px-1">
        <div>
          <dt className="text-small text-ink-muted">{t.auth.fields.email}</dt>
          <dd className="break-all">{user.email}</dd>
        </div>
        {user.phone ? (
          <div>
            <dt className="text-small text-ink-muted">{copy.phone}</dt>
            <dd>{user.phone}</dd>
          </div>
        ) : null}
      </dl>
      {logoutFailed ? (
        <p role="alert" className="px-1 font-semibold text-danger">
          {copy.logoutFailed}
        </p>
      ) : null}
      <button
        type="button"
        disabled={leaving}
        onClick={() => void logout()}
        className={`${buttonClass('secondary')} relative self-start disabled:opacity-70`}
      >
        {leaving ? copy.loggingOut : copy.logout}
      </button>
    </section>
  );
}
