'use client';

import type { FareClass, FareOffer } from '@/contracts/flight';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';
import { formatBDT } from '@/lib/money';

/** One adult's price lines (base fare and each configured tax) and the fare rules. */
export function FareDetails({ offer, rules }: { offer: FareOffer; rules: FareClass | undefined }) {
  const { t, locale } = useI18n();
  const copy = t.search.fare;
  const kg = (n: number) => localDigits(n, locale);
  const perks = rules
    ? [
        format(copy.cabinBag, { kg: kg(rules.cabinBagKg) }),
        rules.checkedBagKg > 0 ? format(copy.checkedBag, { kg: kg(rules.checkedBagKg) }) : copy.noCheckedBag,
        rules.changeFeePoisha === null
          ? copy.noChange
          : rules.changeFeePoisha === 0
            ? copy.freeChange
            : format(copy.changeFee, { fee: formatBDT(rules.changeFeePoisha, locale) }),
        rules.refundable ? copy.refundable : copy.nonRefundable,
        rules.priorityBoarding ? copy.priority : null,
        rules.meal === 'none' ? null : copy.meals[rules.meal],
        rules.lounge ? copy.lounge : null,
      ].filter((perk) => perk !== null)
    : [];

  return (
    <div className="grid gap-4 rounded-control bg-surface-sunken p-4 text-small sm:grid-cols-2">
      <table className="w-full self-start">
        <caption className="pb-1 text-left font-semibold">
          {format(copy.breakdown, { fare: t.seatMap.classes[offer.classCode] })}
        </caption>
        <tbody>
          <tr>
            <th scope="row" className="text-left font-normal">
              {copy.base}
            </th>
            <td className="text-right">{formatBDT(offer.adult.basePoisha, locale)}</td>
          </tr>
          {offer.adult.taxes.map((tax) => (
            <tr key={tax.code}>
              <th scope="row" className="text-left font-normal">
                {tax.label[locale]}
              </th>
              <td className="text-right">{formatBDT(tax.amountPoisha, locale)}</td>
            </tr>
          ))}
          <tr className="border-t border-ink-muted font-semibold">
            <th scope="row" className="pt-1 text-left">
              {copy.total}
            </th>
            <td className="pt-1 text-right">{formatBDT(offer.adult.totalPoisha, locale)}</td>
          </tr>
        </tbody>
      </table>
      <ul className="flex flex-col gap-1">
        {perks.map((perk) => (
          <li key={perk} className="flex items-start gap-2">
            <span aria-hidden="true" className="stitch-line mt-2.5 block w-3 shrink-0 text-thread" />
            {perk}
          </li>
        ))}
      </ul>
    </div>
  );
}
