'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, type SyntheticEvent } from 'react';

import { StitchProgress } from '@/components/states/stitch-progress';
import { buttonClass } from '@/components/ui/button-styles';
import { AuthResponseSchema, PASSWORD_MIN, type User } from '@/contracts/auth';
import { api, type ApiFailure } from '@/features/api/client';
import { forgetPass } from '@/features/boarding-pass/pass-store';
import { format } from '@/i18n/dictionary';
import { writeLocaleCookie } from '@/i18n/locale-cookie';
import { useI18n } from '@/i18n/i18n-provider';
import { toBanglaDigits } from '@/lib/numerals';

import { FailureNotice } from './failure-notice';
import { TextField } from './text-field';
import { useCountdown } from './use-countdown';
import {
  checkForm,
  emptyValues,
  fieldErrors,
  fieldsFor,
  type AuthMode,
  type FieldErrors,
  type FieldName,
} from './validate';
import { displayName } from './display-name';
import { takeReturnPath } from './return-path';

/** How long the success state stays before the Book tab opens. */
const SUCCESS_MS = 900;

const never = () => () => undefined;

const inputProps = {
  nameEn: { type: 'text', autoComplete: 'name' },
  nameBn: { type: 'text', autoComplete: 'off', lang: 'bn' },
  email: { type: 'email', autoComplete: 'email', inputMode: 'email', autoCapitalize: 'none' },
  phone: { type: 'tel', autoComplete: 'tel', inputMode: 'tel' },
  password: { type: 'password' },
} as const;

export function AuthForm({ mode }: { mode: AuthMode }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const copy = t.auth;
  const page = copy[mode];
  const [values, setValues] = useState(emptyValues);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [pending, setPending] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [reveal, setReveal] = useState(false);
  const [secondsLeft, startWait] = useCountdown();
  const form = useRef<HTMLFormElement>(null);
  // Until hydrated, submitting would be a native form post, so the button waits.
  const hydrated = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );

  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => {
      router.replace(takeReturnPath() ?? '/book');
    }, SUCCESS_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [user, router]);

  function focusFirst(found: FieldErrors) {
    const first = fieldsFor[mode].find((name) => found[name]);
    if (first) form.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
  }

  async function submit(event: SyntheticEvent) {
    event.preventDefault();
    if (pending || secondsLeft > 0) return;
    const checked = checkForm(mode, values, locale);
    setFailure(null);
    if (!checked.ok) {
      setErrors(checked.errors);
      focusFirst(checked.errors);
      return;
    }
    setErrors({});
    if (!navigator.onLine) {
      setFailure({ kind: 'offline' });
      return;
    }
    setPending(true);
    const result = await api(`/api/auth/${mode}`, AuthResponseSchema, {
      method: 'POST',
      body: checked.body,
      locale,
    });
    setPending(false);
    if (result.ok) {
      // Passes saved by whoever used this device before must not carry over.
      forgetPass();
      setUser(result.data.user);
      // The account's language wins after logging in.
      if (mode === 'login' && result.data.user.locale !== locale) {
        writeLocaleCookie(result.data.user.locale);
        router.refresh();
      }
      return;
    }
    setFailure(result.failure);
    if (result.failure.kind === 'api') {
      const found = fieldErrors(mode, result.failure.issues);
      if (result.failure.code === 'EMAIL_TAKEN') found.email = 'emailTaken';
      setErrors(found);
      focusFirst(found);
      startWait(result.failure.retryAfterSeconds ?? 0);
    }
  }

  if (user) {
    return (
      <section
        role="status"
        data-testid="auth-success"
        className="stitch-frame flex flex-col items-center gap-4 rounded-card border border-line bg-surface-raised px-6 py-12 text-center"
      >
        <h1 className="text-title font-semibold">
          {format(page.success, { name: displayName(user, locale) })}
        </h1>
        <StitchProgress label={copy.opening} />
        <Link href="/book" className="inline-flex min-h-11 items-center font-semibold text-primary underline">
          {t.common.goToBook}
        </Link>
      </section>
    );
  }

  const min = locale === 'bn' ? toBanglaDigits(String(PASSWORD_MIN)) : String(PASSWORD_MIN);
  const message = (name: FieldName) => {
    const key = errors[name];
    if (!key) return undefined;
    const template = (copy.validation as Partial<Record<string, string>>)[key] ?? copy.validation.invalid;
    return format(template, { min });
  };
  const hints: Partial<Record<FieldName, string>> = {
    nameBn: copy.hints.nameBn,
    phone: copy.hints.phone,
    password: mode === 'signup' ? format(copy.hints.password, { min }) : undefined,
  };

  return (
    <section className="stitch-frame flex flex-col gap-4 rounded-card border border-line bg-surface-raised p-6">
      <header className="flex flex-col gap-1 px-1 pt-1">
        <h1 className="text-title font-semibold">{page.title}</h1>
        <p className="text-small text-ink-muted">{page.intro}</p>
      </header>

      <form
        ref={form}
        method="post"
        noValidate
        aria-busy={pending}
        onSubmit={(event) => void submit(event)}
        className="relative flex flex-col gap-4 px-1 pb-1"
      >
        {failure ? <FailureNotice failure={failure} mode={mode} secondsLeft={secondsLeft} /> : null}

        {fieldsFor[mode].map((name) => (
          <TextField
            key={name}
            id={`${mode}-${name}`}
            name={name}
            label={copy.fields[name]}
            hint={hints[name]}
            error={message(name)}
            required={name !== 'nameBn' && name !== 'phone'}
            value={values[name]}
            onChange={(event) => {
              const { value } = event.target;
              setValues((previous) => ({ ...previous, [name]: value }));
              setErrors((previous) => ({ ...previous, [name]: undefined }));
            }}
            {...inputProps[name]}
            {...(name === 'password'
              ? {
                  type: reveal ? 'text' : 'password',
                  autoComplete: mode === 'login' ? 'current-password' : 'new-password',
                  trailing: (
                    <button
                      type="button"
                      aria-pressed={reveal}
                      onClick={() => {
                        setReveal(!reveal);
                      }}
                      className="min-h-12 shrink-0 rounded-control border border-line px-3 text-small font-semibold text-primary aria-pressed:bg-surface-sunken"
                    >
                      {copy.showPassword}
                    </button>
                  ),
                }
              : {})}
          />
        ))}

        <button
          type="submit"
          disabled={!hydrated || pending || secondsLeft > 0}
          className={`${buttonClass('primary')} min-h-12 disabled:cursor-not-allowed disabled:opacity-70`}
        >
          {pending ? page.pending : page.submit}
        </button>
        {pending ? <StitchProgress label={copy.checking} /> : null}
      </form>

      <p className="px-1 text-center text-small">
        {page.switchPrompt}{' '}
        <Link
          href={mode === 'login' ? '/signup' : '/login'}
          className="inline-flex min-h-11 items-center font-semibold text-primary underline"
        >
          {page.switchAction}
        </Link>
      </p>
      <p className="px-1 text-center text-small">
        <Link href="/book" className="inline-flex min-h-11 items-center text-ink-muted underline">
          {copy.browse}
        </Link>
      </p>
    </section>
  );
}
