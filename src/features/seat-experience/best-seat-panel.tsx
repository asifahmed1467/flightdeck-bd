'use client';

import { buttonClass } from '@/components/ui/button-styles';
import { useI18n } from '@/i18n/i18n-provider';

import { PreferenceFields } from './preference-fields';
import { useSeatPreferences, type SeatPreferences } from './preferences';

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
        <PreferenceFields />
      </details>
    </div>
  );
}
