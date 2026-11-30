'use client';

import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';

import { LanguageSwitcher } from '@/components/shell/language-switcher';
import { ProfileResponseSchema } from '@/contracts/profile';
import { api } from '@/features/api/client';
import { PreferenceFields } from '@/features/seat-experience/preference-fields';
import { useI18n } from '@/i18n/i18n-provider';
import { subscribeNumerals, wantsLatinDigits, writeNumerals } from '@/i18n/numerals-cookie';

import { SavedPassengers } from './saved-passengers';

const card = 'flex flex-col gap-3 rounded-card border border-line bg-surface-raised p-6';

export function ProfileSettings() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const copy = t.profile;
  const latin = useSyncExternalStore(subscribeNumerals, wantsLatinDigits, () => false);
  const [failed, setFailed] = useState(false);

  async function setBangla(banglaNumerals: boolean) {
    writeNumerals(banglaNumerals ? 'bn' : 'latn');
    setFailed(false);
    const result = await api('/api/profile', ProfileResponseSchema, {
      locale,
      method: 'PATCH',
      body: { preferences: { banglaNumerals } },
    });
    // Signed out, the choice stays on this device.
    if (!result.ok && !(result.failure.kind === 'api' && result.failure.code === 'UNAUTHORIZED')) {
      setFailed(true);
    }
    router.refresh();
  }

  return (
    <>
      <SavedPassengers />
      <section aria-labelledby="profile-seat" className={card}>
        <h2 id="profile-seat" className="text-title font-semibold">
          {copy.seatHeading}
        </h2>
        <p className="text-ink-muted">{copy.seatBody}</p>
        <PreferenceFields />
      </section>
      <section aria-labelledby="profile-language" className={card}>
        <h2 id="profile-language" className="text-title font-semibold">
          {t.pages.profile.languageHeading}
        </h2>
        <p className="text-ink-muted">{t.pages.profile.languageBody}</p>
        <LanguageSwitcher className="self-start" />
        <h3 className="font-semibold">{copy.numbersHeading}</h3>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            className="size-5"
            checked={!latin}
            onChange={(event) => void setBangla(event.target.checked)}
          />
          {copy.numerals}
        </label>
        <p className="text-small text-ink-muted">{copy.numeralsHint}</p>
        {failed ? (
          <p role="alert" className="font-semibold">
            {copy.saveFailed}
          </p>
        ) : null}
      </section>
    </>
  );
}
