'use client';

import { useEffect, useState } from 'react';

import { useI18n } from '@/i18n/i18n-provider';

import { pullPreferences, pushPreferences } from './preference-sync';
import { savePreferences, useSeatPreferences, type SeatPreferences } from './preferences';

const toggles = ['quiet', 'legroom', 'view', 'sameClass'] as const;
const selects = {
  position: ['any', 'window', 'aisle'],
  zone: ['any', 'front', 'middle', 'rear'],
  sun: ['any', 'shade', 'sun'],
} as const;

/** The seat preference controls, shared by the seat map and Profile. */
export function PreferenceFields() {
  const { t, locale } = useI18n();
  const copy = t.seats.best;
  const prefs = useSeatPreferences();
  const [sync, setSync] = useState<'device' | 'account' | 'failed'>('device');

  useEffect(() => {
    let live = true;
    void pullPreferences(locale).then((result) => {
      if (live && result.ok) setSync('account');
    });
    return () => {
      live = false;
    };
  }, [locale]);

  function change(next: SeatPreferences) {
    savePreferences(next);
    if (sync === 'device') return;
    void pushPreferences(next, locale).then((result) => {
      setSync(result.ok ? 'account' : 'failed');
    });
  }

  return (
    <div className="flex flex-col gap-3 pt-1">
      {(['position', 'zone', 'sun'] as const).map((name) => (
        <fieldset key={name} className="flex flex-col gap-1">
          <legend className="font-semibold">{copy[name].label}</legend>
          <div className="flex flex-wrap gap-2">
            {selects[name].map((value) => (
              <label
                key={value}
                className="flex min-h-11 items-center gap-2 rounded-control border border-line px-3 has-checked:border-primary has-checked:bg-surface-sunken"
              >
                <input
                  type="radio"
                  name={`pref-${name}`}
                  checked={prefs[name] === value}
                  onChange={() => {
                    change({ ...prefs, [name]: value });
                  }}
                />
                {(copy[name] as Record<string, string>)[value]}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="flex flex-col">
        {toggles.map((name) => (
          <label key={name} className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              className="size-5"
              checked={prefs[name]}
              onChange={(event) => {
                change({ ...prefs, [name]: event.target.checked });
              }}
            />
            {copy[name]}
          </label>
        ))}
      </div>
      <p role="status" className="text-ink-muted">
        {sync === 'account' ? copy.synced : sync === 'failed' ? copy.syncFailed : copy.saved}
      </p>
    </div>
  );
}
