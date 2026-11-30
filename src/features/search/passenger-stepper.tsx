'use client';

import { MAX_PASSENGERS, type PassengerCounts } from '@/contracts/search';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';

import { normalisePassengers } from './search-model';

const kinds = ['adults', 'children', 'infants'] as const;
const MINIMUM = { adults: 1, children: 0, infants: 0 };

const button =
  'flex size-11 items-center justify-center rounded-full border border-primary text-title font-semibold text-primary disabled:border-line disabled:text-ink-muted';

export function PassengerStepper({
  value,
  onChange,
}: {
  value: PassengerCounts;
  onChange: (value: PassengerCounts) => void;
}) {
  const { t, locale } = useI18n();
  const copy = t.search.passengers;
  const full = value.adults + value.children >= MAX_PASSENGERS;
  const canAdd = { adults: !full, children: !full, infants: value.infants < value.adults };
  const step = (kind: (typeof kinds)[number], by: number) => {
    onChange(normalisePassengers({ ...value, [kind]: value[kind] + by }));
  };

  return (
    <fieldset className="flex flex-col gap-2 rounded-control border border-line bg-surface-raised px-4 py-3">
      <legend className="sr-only">{copy.legend}</legend>
      {kinds.map((kind) => (
        <div key={kind} className="flex items-center justify-between gap-3">
          <span className="flex flex-col">
            <span className="font-semibold">{copy[kind].label}</span>
            <span className="text-small text-ink-muted">{copy[kind].hint}</span>
          </span>
          <span className="flex items-center gap-2">
            <button
              type="button"
              className={button}
              aria-label={format(copy.remove, { kind: copy[kind].label })}
              disabled={value[kind] <= MINIMUM[kind]}
              onClick={() => {
                step(kind, -1);
              }}
            >
              −
            </button>
            <output aria-label={copy[kind].label} className="w-8 text-center font-semibold">
              {localDigits(value[kind], locale)}
            </output>
            <button
              type="button"
              className={button}
              aria-label={format(copy.add, { kind: copy[kind].label })}
              disabled={!canAdd[kind]}
              onClick={() => {
                step(kind, 1);
              }}
            >
              +
            </button>
          </span>
        </div>
      ))}
      <p className="text-small text-ink-muted">
        {format(copy.limit, { max: localDigits(MAX_PASSENGERS, locale) })}
      </p>
    </fieldset>
  );
}
