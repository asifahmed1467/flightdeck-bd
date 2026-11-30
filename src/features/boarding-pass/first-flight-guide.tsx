'use client';

import type { BoardingPassResponse } from '@/contracts/boarding-pass';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';
import { formatDhakaTime } from '@/lib/time';

const STEPS = ['arrive', 'checkin', 'security', 'boarding', 'onboard'] as const;

/** A gentle walkthrough, open for first-time flyers and one tap away for everyone else. */
export function FirstFlightGuide({
  flight,
  open,
}: {
  flight: BoardingPassResponse['flight'];
  open: boolean;
}) {
  const { t, locale } = useI18n();
  const copy = t.pass.guide;
  const values = {
    boarding: formatDhakaTime(flight.boardingAt, locale),
    close: formatDhakaTime(flight.gateClosesAt, locale),
  };
  return (
    <details open={open || undefined} className="rounded-card border border-line bg-surface-raised p-4">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">{copy.heading}</summary>
      <ol className="flex flex-col gap-3 pt-2">
        {STEPS.map((step, i) => (
          <li key={step} className="flex gap-3">
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-thread text-small font-semibold"
            >
              {localDigits(i + 1, locale)}
            </span>
            <div>
              <h3 className="font-semibold">{format(copy.steps[step].title, values)}</h3>
              <p className="text-small text-ink-muted">{format(copy.steps[step].body, values)}</p>
            </div>
          </li>
        ))}
      </ol>
    </details>
  );
}
