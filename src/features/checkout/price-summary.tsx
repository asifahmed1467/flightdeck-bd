'use client';

import type { PriceLine } from '@/contracts/flight';
import { format } from '@/i18n/dictionary';
import { useI18n } from '@/i18n/i18n-provider';
import { formatBDT } from '@/lib/money';

/**
 * Fare and tax lines with the total. Display only: the server computes every amount.
 * Discount lines (negative amounts) show as savings, with the total before them struck through.
 */
export function PriceSummary({
  lines,
  totalPoisha,
  note,
}: {
  lines: readonly PriceLine[];
  totalPoisha: number;
  note?: string;
}) {
  const { t, locale } = useI18n();
  const copy = t.checkout.price;
  const savedPoisha = -lines.reduce((sum, line) => sum + Math.min(0, line.amountPoisha), 0);
  return (
    <section aria-labelledby="price-heading" className="rounded-card border border-line bg-surface-raised p-6">
      <h2 id="price-heading" className="font-semibold">
        {copy.heading}
      </h2>
      <dl className="mt-3 flex flex-col gap-1.5">
        {lines.map((line) =>
          line.amountPoisha < 0 ? (
            <div
              key={line.code}
              className="promo-line flex items-center justify-between gap-3 rounded-control px-3 py-2 text-small font-semibold motion-safe:animate-rise-in"
            >
              <dt className="flex items-center gap-2">
                <svg viewBox="0 0 16 16" width={14} height={14} aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M2 2h5.6l6.4 6.4-5.6 5.6L2 7.6Zm3 2a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z"
                  />
                </svg>
                {line.label[locale]}
              </dt>
              <dd>−{formatBDT(-line.amountPoisha, locale)}</dd>
            </div>
          ) : (
            <div key={line.code} className="flex justify-between gap-3 text-small">
              <dt>{line.label[locale]}</dt>
              <dd>{formatBDT(line.amountPoisha, locale)}</dd>
            </div>
          ),
        )}
        <div className="mt-2 flex items-baseline justify-between gap-3 border-t border-line pt-3">
          <dt className="text-title font-semibold">{copy.total}</dt>
          <dd className="flex flex-col items-end">
            {savedPoisha > 0 ? (
              <span className="text-small text-ink-muted">
                <span aria-hidden="true" className="line-through">
                  {formatBDT(totalPoisha + savedPoisha, locale)}
                </span>
                <span className="sr-only">
                  {format(copy.was, { amount: formatBDT(totalPoisha + savedPoisha, locale) })}
                </span>
              </span>
            ) : null}
            <span className="text-title font-bold">{formatBDT(totalPoisha, locale)}</span>
          </dd>
        </div>
      </dl>
      {savedPoisha > 0 ? (
        <p className="promo-saved mt-3 inline-flex rounded-full px-3 py-1 text-small font-bold">
          {format(copy.saved, { amount: formatBDT(savedPoisha, locale) })}
        </p>
      ) : null}
      {note ? <p className="mt-2 text-small text-ink-muted">{note}</p> : null}
    </section>
  );
}
