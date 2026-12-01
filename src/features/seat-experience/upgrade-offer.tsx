'use client';

import { FARE_CLASSES } from '@/config/fares';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';
import { formatBDT } from '@/lib/money';
import type { Seat } from '@/contracts/seat-map';

import type { Upgrade } from './upgrade-model';

/** "For ৳X more": what the better cabin adds, and one tap to move there. */
export function UpgradeOffer({
  from,
  upgrade,
  onAccept,
}: {
  from: Seat;
  upgrade: Upgrade;
  onAccept: () => void;
}) {
  const { t, locale } = useI18n();
  const copy = t.seats.upgrade;
  const now = FARE_CLASSES.find((fare) => fare.code === from.classCode);
  const next = FARE_CLASSES.find((fare) => fare.code === upgrade.seat.classCode);
  if (!now || !next) return null;
  const kg = (value: number) => localDigits(value, locale);

  // Only what actually gets better.
  const gains = [
    next.checkedBagKg > now.checkedBagKg && format(copy.checkedBag, { kg: kg(next.checkedBagKg) }),
    next.cabinBagKg > now.cabinBagKg && format(copy.cabinBag, { kg: kg(next.cabinBagKg) }),
    next.meal !== now.meal && next.meal !== 'none' && copy.meals[next.meal],
    next.lounge && !now.lounge && copy.lounge,
    next.priorityBoarding && !now.priorityBoarding && copy.priority,
    next.refundable && !now.refundable && copy.refundable,
  ].filter((gain): gain is string => typeof gain === 'string');

  const seatNo = localDigits(upgrade.seat.seatNo, locale);

  return (
    <section aria-labelledby="upgrade-offer" className="upgrade-card flex flex-col gap-3 rounded-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-small font-semibold text-thread">{copy.eyebrow}</p>
          <h2 id="upgrade-offer" className="text-title font-bold">
            {next.name[locale]}
          </h2>
        </div>
        <p className="text-right">
          <span className="block text-title font-black text-thread">
            +{formatBDT(upgrade.extraPoisha, locale)}
          </span>
          <span className="text-small text-ink-muted">{format(copy.seat, { seat: seatNo })}</span>
        </p>
      </div>
      <ul className="flex flex-col gap-1 text-small">
        {gains.map((gain) => (
          <li key={gain} className="flex gap-2">
            <span aria-hidden="true" className="font-bold text-success">
              ✓
            </span>
            {gain}
          </li>
        ))}
      </ul>
      <button type="button" className="hero-btn hero-btn-primary justify-center" onClick={onAccept}>
        {format(copy.accept, { seat: seatNo })}
      </button>
    </section>
  );
}
