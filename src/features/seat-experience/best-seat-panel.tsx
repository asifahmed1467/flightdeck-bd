'use client';

import { buttonClass } from '@/components/ui/button-styles';
import { useI18n } from '@/i18n/i18n-provider';

import { savePreferences, useSeatPreferences, type SeatPreferences } from './preferences';

const toggles = ['quiet', 'legroom', 'view', 'sameClass'] as const;
const selects = { position: ['any', 'window', 'aisle'], sun: ['any', 'shade', 'sun'] } as const;

/** "Best seat for me" with the preferences it uses, editable in place. */
export function BestSeatPanel({
  onPick,
  disabled,
}: {
  onPick: (prefs: SeatPreferences) => void;
  disabled: boolean;
}) {
  const { t } = useI18n();
  const copy = t.seats.best;
  const prefs = useSeatPreferences();

  return (
    <div className="flex flex-col gap-2 rounded-card border border-line bg-surface-raised p-3">
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          onPick(prefs);
        }}
        className={`${buttonClass('secondary')} disabled:opacity-60`}
      >
        <svg viewBox="0 0 16 16" width={16} height={16} aria-hidden="true" fill="currentColor">
          <path d="M8 1l1.8 4.7L15 6l-4 3.3 1.3 5.2L8 11.7l-4.3 2.8L5 9.3 1 6l5.2-.3Z" />
        </svg>
        {copy.action}
      </button>
      <details className="text-small">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-primary">
          {copy.preferences}
        </summary>
        <div className="flex flex-col gap-3 pt-1">
          {(['position', 'sun'] as const).map((name) => (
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
                        savePreferences({ ...prefs, [name]: value });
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
                    savePreferences({ ...prefs, [name]: event.target.checked });
                  }}
                />
                {copy[name]}
              </label>
            ))}
          </div>
          <p className="text-ink-muted">{copy.saved}</p>
        </div>
      </details>
    </div>
  );
}
