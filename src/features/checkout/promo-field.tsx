'use client';

import { useId, useState } from 'react';

import { findPromo, promoDiscountPoisha } from '@/config/promo';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';
import { formatBDT } from '@/lib/money';

/** Fixed confetti pieces (angle in degrees, distance in px), same on every render. */
const CONFETTI = Array.from({ length: 18 }, (_, i) => ({
  angle: (i * 360) / 18 + (i % 2) * 9,
  distance: 70 + (i % 3) * 26,
  tone: i % 3,
}));

/**
 * Promo code entry. Checks the code at once with the shared rules (the server applies it
 * again when the booking is saved) and celebrates a valid one with a coupon and the saving.
 */
export function PromoField({
  applied,
  totalPoisha,
  serverError,
  onApply,
}: {
  /** The applied code, or null. */
  applied: string | null;
  /** The total before the discount, to show what is saved. */
  totalPoisha: number;
  /** A message from the server about the code, if it refused it. */
  serverError?: string | undefined;
  onApply: (code: string | null) => void;
}) {
  const { t, locale } = useI18n();
  const copy = t.checkout.promo;
  const id = useId();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const promo = findPromo(applied);
  const shown = error ?? serverError ?? null;

  function apply() {
    if (!draft.trim()) {
      setError(copy.empty);
      setTries((n) => n + 1);
      return;
    }
    const found = findPromo(draft);
    if (!found) {
      setError(copy.invalid);
      setTries((n) => n + 1);
      return;
    }
    setError(null);
    onApply(found.code);
  }

  if (promo) {
    const saving = formatBDT(promoDiscountPoisha(totalPoisha, promo.percent), locale);
    return (
      <section aria-labelledby={`${id}-h`} className="relative">
        <h2 id={`${id}-h`} className="sr-only">
          {copy.heading}
        </h2>
        <div className="promo-coupon relative flex items-center gap-4 overflow-hidden rounded-card p-5 motion-safe:animate-rise-in">
          {/* Confetti burst from the stamp. */}
          <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-14">
            {CONFETTI.map((piece) => (
              <span
                key={piece.angle}
                className={`promo-confetti promo-confetti-${String(piece.tone)} motion-safe:animate-confetti`}
                style={{
                  ['--dx' as string]: `${String(Math.cos((piece.angle * Math.PI) / 180) * piece.distance)}px`,
                  ['--dy' as string]: `${String(Math.sin((piece.angle * Math.PI) / 180) * piece.distance)}px`,
                  ['--spin' as string]: `${String(piece.angle * 2)}deg`,
                }}
              />
            ))}
          </span>
          <span className="promo-stamp flex size-20 shrink-0 flex-col items-center justify-center rounded-full text-center leading-none motion-safe:animate-seat-stamp">
            <span className="text-title font-black">{localDigits(promo.percent, locale)}%</span>
            <span className="text-[0.65rem] font-bold tracking-widest uppercase">
              {copy.off}
            </span>
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="flex flex-wrap items-center gap-2 font-semibold" role="status">
              <svg viewBox="0 0 20 20" width={18} height={18} aria-hidden="true" className="shrink-0">
                <circle cx="10" cy="10" r="9" fill="currentColor" opacity="0.18" />
                <path
                  d="m5.5 10.5 3 3 6-7"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {format(copy.applied, { code: promo.code })}
              <span className="promo-code-chip">{promo.code}</span>
            </p>
            <p className="text-title font-black">{format(copy.saving, { amount: saving })}</p>
          </div>
          <button
            type="button"
            className="min-h-11 shrink-0 rounded-control px-3 text-small font-semibold underline"
            onClick={() => {
              setDraft('');
              onApply(null);
            }}
          >
            {copy.remove}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby={`${id}-h`}
      className="flex flex-col gap-2 rounded-card border border-dashed border-primary/40 bg-surface-raised p-5"
    >
      <h2 id={`${id}-h`} className="flex items-center gap-2 font-semibold">
        <svg viewBox="0 0 24 24" width={22} height={22} aria-hidden="true" className="text-primary">
          <path
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
            d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4Z"
          />
          <path stroke="currentColor" strokeWidth="1.8" strokeDasharray="2 2" d="M9 6v12" />
          <path fill="currentColor" d="M13 10.5a1 1 0 1 0 0-.01ZM17 15.5a1 1 0 1 0 0-.01Z" />
          <path stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" d="m17.5 9.5-5 6" />
        </svg>
        {copy.label}
      </h2>
      <div key={tries} className={`flex gap-2 ${shown ? 'motion-safe:animate-seat-shake' : ''}`}>
        <label htmlFor={`${id}-code`} className="sr-only">
          {copy.heading}
        </label>
        <input
          id={`${id}-code`}
          value={draft}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={20}
          placeholder={copy.placeholder}
          aria-invalid={shown ? true : undefined}
          aria-describedby={shown ? `${id}-err` : undefined}
          onChange={(event) => {
            setDraft(event.target.value);
            setError(null);
          }}
          onKeyDown={(event) => {
            // Enter applies the code instead of submitting the whole form.
            if (event.key === 'Enter') {
              event.preventDefault();
              apply();
            }
          }}
          className="min-h-11 min-w-0 flex-1 rounded-control border border-line bg-surface px-3 font-semibold tracking-widest uppercase placeholder:font-normal placeholder:tracking-normal placeholder:normal-case aria-invalid:border-danger"
        />
        <button
          type="button"
          onClick={apply}
          className="min-h-11 rounded-control bg-primary px-5 font-semibold text-on-primary"
        >
          {copy.apply}
        </button>
      </div>
      {shown ? (
        <p id={`${id}-err`} role="alert" className="text-small font-semibold text-danger">
          {shown}
        </p>
      ) : null}
    </section>
  );
}
