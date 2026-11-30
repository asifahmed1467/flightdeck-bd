'use client';

import { seatCapacity } from '@/config/fleet';
import type { FlightDetail } from '@/contracts/flight';
import type { SeatMapResponse } from '@/contracts/seat-map';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';
import { formatDhakaDateTime } from '@/lib/time';

export function FlightHeader({
  detail,
  aircraft,
}: {
  detail: FlightDetail | undefined;
  aircraft: SeatMapResponse;
}) {
  const { t, locale } = useI18n();
  const { aircraftType } = aircraft;

  return (
    <header className="flex flex-col gap-2">
      <h1 className="text-display font-semibold">{t.seats.title}</h1>
      <span aria-hidden="true" className="stitch-line block w-24 text-thread" />
      {detail ? (
        <p className="font-semibold">
          {detail.origin.city[locale]} → {detail.destination.city[locale]} ·{' '}
          {formatDhakaDateTime(detail.depAt, locale)} ·{' '}
          {format(t.search.results.flight, { number: detail.flightNo })}
        </p>
      ) : null}
      <p className="text-small text-ink-muted">
        {aircraftType.name[locale]} ·{' '}
        {format(t.seatMap.capacity, { count: localDigits(seatCapacity(aircraftType.layout), locale) })}
      </p>
    </header>
  );
}
