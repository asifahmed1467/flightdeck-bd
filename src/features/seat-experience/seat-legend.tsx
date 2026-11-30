'use client';

import type { CabinClass } from '@/contracts/common';
import { useI18n } from '@/i18n/i18n-provider';

import type { DisplayStatus } from './seat-label';
import { classStyles, SeatIcon, statusStyles } from './seat-visuals';

const statuses: DisplayStatus[] = ['available', 'selected', 'heldByMe', 'held', 'booked', 'blocked'];

function Swatch({ classCode, status }: { classCode: CabinClass; status: DisplayStatus }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex size-7 items-center justify-center rounded-md border-2 ${classStyles[classCode].border} ${statusStyles[status]}`}
      style={status === 'available' ? classStyles[classCode].pattern : undefined}
    >
      <SeatIcon classCode={classCode} status={status} />
    </span>
  );
}

/** Key to the class shapes and seat states shown in the grid. */
export function SeatLegend({ classCodes }: { classCodes: CabinClass[] }) {
  const { t } = useI18n();
  const copy = t.seatMap;
  return (
    <div className="flex flex-col gap-2 text-small">
      <ul aria-label={copy.legend.classes} className="flex flex-wrap gap-x-4 gap-y-2">
        {classCodes.map((code) => (
          <li key={code} className="flex items-center gap-2">
            <Swatch classCode={code} status="available" />
            {copy.classes[code]}
          </li>
        ))}
      </ul>
      <ul aria-label={copy.legend.status} className="flex flex-wrap gap-x-4 gap-y-2">
        {statuses.map((status) => (
          <li key={status} className="flex items-center gap-2">
            <Swatch classCode="LITE" status={status} />
            {copy.status[status]}
          </li>
        ))}
      </ul>
    </div>
  );
}
