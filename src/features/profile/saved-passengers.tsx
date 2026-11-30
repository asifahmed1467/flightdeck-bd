'use client';

import { useEffect, useState, type FormEvent } from 'react';

import { FailurePanel } from '@/components/states/failure-panel';
import { StitchProgress } from '@/components/states/stitch-progress';
import { buttonClass } from '@/components/ui/button-styles';
import {
  SavedPassengerInputSchema,
  SavedPassengerSchema,
  SavedPassengersResponseSchema,
  type SavedPassenger,
} from '@/contracts/profile';
import { api, type ApiFailure } from '@/features/api/client';
import { useApiQuery } from '@/features/api/use-api-query';
import { LOGOUT_EVENT } from '@/features/auth/logout-event';
import { PassengerFields } from '@/features/checkout/passenger-fields';
import { blankPassenger, type FormErrors, type PassengerDraft } from '@/features/checkout/passenger-model';
import { problemText } from '@/features/checkout/problem-text';
import { format } from '@/i18n/dictionary';
import { useI18n } from '@/i18n/i18n-provider';
import { dhakaDateKey } from '@/lib/time';

type Editing = { saved: SavedPassenger | null; draft: PassengerDraft; removeDoc: boolean };

const edit = (saved: SavedPassenger | null): Editing => ({
  saved,
  removeDoc: false,
  draft: {
    ...blankPassenger(saved?.type ?? 'ADT', null),
    fullName: saved?.fullName ?? '',
    dob: saved?.dob ?? '',
  },
});

export function SavedPassengers() {
  const { t, locale } = useI18n();
  const copy = t.profile.passengers;
  const query = useApiQuery('/api/profile/passengers', SavedPassengersResponseSchema);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const signedOut = query.failure?.kind === 'api' && query.failure.code === 'UNAUTHORIZED';

  // Logging out above must take the list off the screen.
  const { reload } = query;
  useEffect(() => {
    const clear = () => {
      setEditing(null);
      reload();
    };
    window.addEventListener(LOGOUT_EVENT, clear);
    return () => {
      window.removeEventListener(LOGOUT_EVENT, clear);
    };
  }, [reload]);

  function open(next: Editing | null) {
    setErrors({});
    setFailure(null);
    setEditing(next);
  }

  async function save(event: FormEvent, { saved, draft, removeDoc }: Editing) {
    event.preventDefault();
    const document =
      draft.docType && draft.docNumber.trim()
        ? { type: draft.docType, number: draft.docNumber.trim() }
        : removeDoc
          ? null
          : undefined;
    const body = {
      type: draft.type,
      fullName: draft.fullName,
      ...(draft.dob ? { dob: draft.dob } : {}),
      ...(document === undefined ? {} : { document }),
    };
    const checked = SavedPassengerInputSchema.safeParse(body);
    const found: FormErrors = {};
    if (!draft.fullName.trim()) found['passengers.0.fullName'] = 'passenger.fullName.required';
    if (draft.type !== 'ADT' && !draft.dob) found['passengers.0.dob'] = 'passenger.dob.invalid';
    if (draft.docType && !/^[A-Za-z0-9]{6,20}$/.test(draft.docNumber.trim())) {
      found['passengers.0.document.number'] = 'passenger.document.invalid';
    }
    setErrors(found);
    if (!checked.success || Object.keys(found).length > 0) return;
    setBusy(true);
    setFailure(null);
    const result = await api(
      saved ? `/api/profile/passengers/${saved.id}` : '/api/profile/passengers',
      SavedPassengerSchema,
      { locale, method: saved ? 'PUT' : 'POST', body },
    );
    setBusy(false);
    if (result.ok) {
      open(null);
      query.reload();
    } else {
      setFailure(result.failure);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setFailure(null);
    const result = await api(`/api/profile/passengers/${id}`, null, { locale, method: 'DELETE' });
    setBusy(false);
    if (result.ok) query.reload();
    else setFailure(result.failure);
  }

  const problem = failure
    ? failure.kind === 'api' && failure.code === 'INVALID_STATE'
      ? copy.limit
      : problemText(failure, t)
    : null;

  return (
    <section
      aria-labelledby="saved-passengers"
      className="flex flex-col gap-3 rounded-card border border-line bg-surface-raised p-6"
    >
      <h2 id="saved-passengers" className="text-title font-semibold">
        {copy.heading}
      </h2>
      {signedOut ? <p className="text-ink-muted">{copy.signedOut}</p> : null}
      {query.failure && !signedOut ? <FailurePanel failure={query.failure} onRetry={query.reload} /> : null}
      {query.loading ? <StitchProgress label={t.profile.loading} /> : null}
      {query.data?.passengers.length === 0 ? <p className="text-ink-muted">{copy.empty}</p> : null}
      <ul className="flex flex-col divide-y divide-line">
        {query.data?.passengers.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>
              <span className="font-semibold">{p.fullName}</span>
              <span className="block text-small text-ink-muted">
                {p.type === 'INF' ? copy.infant : t.checkout.passengers.types[p.type]}
                {p.documentMasked ? ` · ${p.documentMasked}` : ''}
              </span>
            </span>
            <span className="flex gap-2">
              <button
                type="button"
                aria-label={format(copy.edit, { name: p.fullName })}
                className={buttonClass('secondary')}
                onClick={() => {
                  open(edit(p));
                }}
              >
                {copy.editShort}
              </button>
              <button
                type="button"
                disabled={busy}
                aria-label={format(copy.remove, { name: p.fullName })}
                className={buttonClass('secondary')}
                onClick={() => void remove(p.id)}
              >
                {copy.removeShort}
              </button>
            </span>
          </li>
        ))}
      </ul>
      {problem ? (
        <p role="alert" className="font-semibold">
          {problem}
        </p>
      ) : null}
      {editing ? (
        <form noValidate onSubmit={(e) => void save(e, editing)} className="flex flex-col gap-3">
          <PassengerFields
            passenger={editing.draft}
            index={0}
            legend={editing.saved?.fullName ?? copy.add}
            today={dhakaDateKey(new Date())}
            errors={errors}
            onChange={(draft) => {
              setEditing({ ...editing, draft });
            }}
          >
            {/* Checkout fixes infants by seat; here any type can be chosen. */}
            <label className="flex min-h-11 items-center gap-3 text-small font-semibold">
              <input
                type="checkbox"
                className="size-5"
                checked={editing.draft.type === 'INF'}
                onChange={(event) => {
                  setEditing({
                    ...editing,
                    draft: { ...editing.draft, type: event.target.checked ? 'INF' : 'ADT' },
                  });
                }}
              />
              {copy.infant}
            </label>
            {editing.saved?.documentMasked ? (
              <>
                <p className="text-small">{format(copy.keepDoc, { doc: editing.saved.documentMasked })}</p>
                <label className="flex min-h-11 items-center gap-3 text-small">
                  <input
                    type="checkbox"
                    className="size-5"
                    checked={editing.removeDoc}
                    onChange={(event) => {
                      setEditing({ ...editing, removeDoc: event.target.checked });
                    }}
                  />
                  {copy.removeDoc}
                </label>
              </>
            ) : null}
          </PassengerFields>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className={buttonClass('primary')}>
              {busy ? copy.saving : copy.save}
            </button>
            <button
              type="button"
              className={buttonClass('secondary')}
              onClick={() => {
                open(null);
              }}
            >
              {copy.cancel}
            </button>
          </div>
        </form>
      ) : query.data ? (
        <button
          type="button"
          className={`${buttonClass('primary')} self-start`}
          onClick={() => {
            open(edit(null));
          }}
        >
          {copy.add}
        </button>
      ) : null}
    </section>
  );
}
