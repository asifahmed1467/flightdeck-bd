'use client';

import { TextField } from '@/features/auth/text-field';
import { useI18n } from '@/i18n/i18n-provider';

import type { DocChoice, FormErrors, PassengerDraft } from './passenger-model';

export const selectClass =
  'min-h-12 w-full rounded-control border border-ink-muted bg-surface-raised px-3 text-body';

const DOC_CHOICES = ['', 'NID', 'PASSPORT', 'BIRTH_CERT'] as const;

export function PassengerFields({
  passenger,
  index,
  legend,
  today,
  errors,
  onChange,
  children,
}: {
  passenger: PassengerDraft;
  index: number;
  legend: string;
  today: string;
  errors: FormErrors;
  onChange: (next: PassengerDraft) => void;
  /** Extra controls: saved-passenger picker, remove button. */
  children?: React.ReactNode;
}) {
  const { t } = useI18n();
  const copy = t.checkout.passengers;
  const id = `passenger-${String(index)}`;
  const message = (field: string) => {
    const key = errors[`passengers.${String(index)}.${field}`];
    return key ? (t.checkout.issues as Partial<Record<string, string>>)[key] : undefined;
  };
  const set = (patch: Partial<PassengerDraft>) => {
    onChange({ ...passenger, ...patch });
  };

  return (
    <fieldset className="flex flex-col gap-3 rounded-card border border-line bg-surface-raised p-4">
      <legend className="px-1 font-semibold">{legend}</legend>
      {children}
      {passenger.type !== 'INF' ? (
        <label className="flex flex-col gap-1 text-small font-semibold">
          {copy.type}
          <select
            className={selectClass}
            value={passenger.type}
            onChange={(event) => {
              set({ type: event.target.value === 'CHD' ? 'CHD' : 'ADT' });
            }}
          >
            <option value="ADT">{copy.types.ADT}</option>
            <option value="CHD">{copy.types.CHD}</option>
          </select>
        </label>
      ) : null}
      <TextField
        id={`${id}-name`}
        label={copy.name}
        hint={copy.nameHint}
        error={message('fullName')}
        autoComplete={index === 0 ? 'name' : 'off'}
        maxLength={80}
        value={passenger.fullName}
        onChange={(event) => {
          set({ fullName: event.target.value });
        }}
      />
      <TextField
        id={`${id}-dob`}
        label={passenger.type === 'ADT' ? copy.dobOptional : copy.dob}
        error={message('dob')}
        type="date"
        max={today}
        value={passenger.dob}
        onChange={(event) => {
          set({ dob: event.target.value });
        }}
      />
      <details open={passenger.docType !== '' || undefined}>
        <summary className="min-h-11 cursor-pointer py-2 text-small font-semibold">{copy.document}</summary>
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-small font-semibold">
            {copy.docType}
            <select
              className={selectClass}
              value={passenger.docType}
              onChange={(event) => {
                set({ docType: DOC_CHOICES.find((c) => c === event.target.value) ?? ('' as DocChoice) });
              }}
            >
              {DOC_CHOICES.map((choice) => (
                <option key={choice} value={choice}>
                  {copy.docTypes[choice || 'none']}
                </option>
              ))}
            </select>
          </label>
          {passenger.docType ? (
            <TextField
              id={`${id}-doc`}
              label={copy.docNumber}
              hint={copy.docHint}
              error={message('document.number')}
              autoComplete="off"
              maxLength={20}
              value={passenger.docNumber}
              onChange={(event) => {
                set({ docNumber: event.target.value });
              }}
            />
          ) : null}
        </div>
      </details>
    </fieldset>
  );
}
