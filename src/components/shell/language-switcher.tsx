'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

import { ProfileResponseSchema } from '@/contracts/profile';
import { api } from '@/features/api/client';
import { locales, type Locale } from '@/i18n/config';
import { useI18n } from '@/i18n/i18n-provider';
import { writeLocaleCookie } from '@/i18n/locale-cookie';

/**
 * Stores the choice in a cookie and re-renders the server tree with
 * router.refresh(), so server-rendered copy, <html lang> and titles switch
 * without a full reload and without changing the URL.
 */
export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function choose(next: Locale) {
    if (next === locale) return;
    writeLocaleCookie(next);
    // Signed-in users keep the choice on their account; signed out, this is refused and ignored.
    void api('/api/profile', ProfileResponseSchema, {
      locale: next,
      method: 'PATCH',
      body: { locale: next },
    });
    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <div
      role="group"
      aria-label={t.common.language}
      aria-busy={pending || undefined}
      className={`inline-flex rounded-control border border-line bg-surface-raised p-0.5 ${className}`}
    >
      {locales.map((option) => {
        const selected = option === locale;
        return (
          <button
            key={option}
            type="button"
            lang={option}
            aria-pressed={selected}
            onClick={() => {
              choose(option);
            }}
            className={`min-h-11 min-w-11 rounded-[calc(var(--radius-control)-2px)] px-3 text-small transition-colors duration-200 ${
              selected
                ? 'bg-primary font-semibold text-on-primary underline decoration-2 underline-offset-4'
                : 'text-ink-muted hover:bg-surface-sunken hover:text-ink'
            }`}
          >
            {t.common.languageNames[option]}
          </button>
        );
      })}
    </div>
  );
}
