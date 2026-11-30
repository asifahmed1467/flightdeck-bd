'use client';

import type { PriceLine } from '@/contracts/flight';
import { useI18n } from '@/i18n/i18n-provider';
import { formatBDT } from '@/lib/money';

/** Fare and tax lines with the total. Display only: the server computes every amount. */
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
  return (
    <section aria-labelledby="price-heading" className="stitch-frame rounded-card bg-surface-sunken p-6">
      <h2 id="price-heading" className="font-semibold">
        {copy.heading}
      </h2>
      <dl className="mt-2 flex flex-col gap-1">
        {lines.map((line) => (
          <div key={line.code} className="flex justify-between gap-3 text-small">
            <dt>{line.label[locale]}</dt>
            <dd>{formatBDT(line.amountPoisha, locale)}</dd>
          </div>
        ))}
        <div className="mt-2 flex justify-between gap-3 border-t border-line pt-2 text-title font-semibold">
          <dt>{copy.total}</dt>
          <dd>{formatBDT(totalPoisha, locale)}</dd>
        </div>
      </dl>
      {note ? <p className="mt-2 text-small text-ink-muted">{note}</p> : null}
    </section>
  );
}
