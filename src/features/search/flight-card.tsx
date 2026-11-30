'use client';

import Link from 'next/link';
import { useId, useState } from 'react';

import { getLivery } from '@/config/liveries';
import type { FareClass, FareOffer, FlightSummary } from '@/contracts/flight';
import type { PassengerCounts } from '@/contracts/search';
import { classStyles, SeatIcon } from '@/features/seat-experience/seat-visuals';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';
import { formatBDT } from '@/lib/money';
import { dhakaDateKey, formatDhakaTime } from '@/lib/time';

import { FareDetails } from './fare-details';
import { passengerQuery } from './search-model';

const LOW_SEATS = 5;

function useDuration() {
  const { t, locale } = useI18n();
  return (minutes: number) => {
    const h = Math.floor(minutes / 60);
    const values = { h: localDigits(h, locale), m: localDigits(minutes % 60, locale) };
    return format(h > 0 ? t.search.results.durationHours : t.search.results.durationMinutes, values);
  };
}

function Fare({
  fare,
  flight,
  passengers,
  open,
  detailsId,
  onToggle,
}: {
  fare: FareOffer;
  flight: FlightSummary;
  passengers: PassengerCounts;
  open: boolean;
  detailsId: string;
  onToggle: () => void;
}) {
  const { t, locale } = useI18n();
  const copy = t.search.results;
  const look = classStyles[fare.classCode];
  const name = t.seatMap.classes[fare.classCode];
  const price = formatBDT(fare.adult.totalPoisha, locale);

  return (
    <li
      className={`flex flex-col gap-2 rounded-control border-2 p-3 ${look.border} ${fare.available ? '' : 'bg-surface-sunken'}`}
    >
      <span className="flex items-center gap-2 text-small font-semibold">
        <span
          aria-hidden="true"
          className="flex size-6 items-center justify-center rounded"
          style={look.pattern}
        >
          <SeatIcon classCode={fare.classCode} status="available" />
        </span>
        {name}
      </span>
      <span className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="text-title font-semibold">{price}</span>
        <span className="text-small text-ink-muted">{copy.perAdult}</span>
      </span>
      {fare.available && fare.seatsLeft <= LOW_SEATS ? (
        <span className="text-small font-semibold text-danger">
          {format(copy.seatsLeft, { count: localDigits(fare.seatsLeft, locale) })}
        </span>
      ) : null}
      <span className="mt-auto flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={detailsId}
          aria-label={format(copy.detailsFor, { fare: name })}
          onClick={onToggle}
          className="min-h-11 text-small font-semibold text-primary underline"
        >
          {copy.details}
        </button>
        {fare.available ? (
          <Link
            href={`/book/seats/${flight.id}?class=${fare.classCode}&${passengerQuery(passengers)}`}
            aria-label={format(copy.chooseFor, { fare: name, price, number: flight.flightNo })}
            className="inline-flex min-h-11 items-center rounded-control bg-primary px-4 font-semibold text-on-primary"
          >
            {copy.choose}
          </Link>
        ) : (
          <span className="text-small font-semibold text-ink-muted">{copy.soldOut}</span>
        )}
      </span>
    </li>
  );
}

export function FlightCard({
  flight,
  fareClasses,
  passengers,
}: {
  flight: FlightSummary;
  fareClasses: readonly FareClass[];
  passengers: PassengerCounts;
}) {
  const { t, locale } = useI18n();
  const copy = t.search.results;
  const duration = useDuration();
  const [open, setOpen] = useState<string | null>(null);
  const headingId = useId();
  const detailsId = useId();
  const livery = getLivery(flight.aircraft.liveryId);
  const openFare = flight.fares.find((f) => f.classCode === open);
  const nextDay = dhakaDateKey(flight.arrAt) !== dhakaDateKey(flight.depAt);

  return (
    <article
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-card border border-line bg-surface-raised p-4"
    >
      <header className="flex flex-col gap-2">
        <h3
          id={headingId}
          className="flex flex-wrap items-center justify-between gap-2 text-small font-semibold"
        >
          <span className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-4 w-8 rounded-full border-b-4"
              style={{ background: livery.primary, borderColor: livery.secondary }}
            />
            {format(copy.flight, { number: flight.flightNo })}
          </span>
          <span className="font-normal text-ink-muted">{flight.aircraft.typeName[locale]}</span>
        </h3>
        <div className="flex items-center gap-3">
          <p className="flex flex-col">
            <span className="text-title font-semibold">{formatDhakaTime(flight.depAt, locale)}</span>
            <span className="text-small text-ink-muted">
              {flight.origin.city[locale]} {flight.origin.iata}
            </span>
          </p>
          <p className="flex flex-1 flex-col items-center text-center text-small text-ink-muted">
            <span>{duration(flight.blockMinutes)}</span>
            <span aria-hidden="true" className="stitch-line block w-full text-thread" />
            <span>{copy.nonstop}</span>
          </p>
          <p className="flex flex-col items-end">
            <span className="text-title font-semibold">{formatDhakaTime(flight.arrAt, locale)}</span>
            <span className="text-small text-ink-muted">
              {flight.destination.city[locale]} {flight.destination.iata}
            </span>
            {nextDay ? <span className="text-small text-warning">{copy.nextDay}</span> : null}
          </p>
        </div>
        {flight.status === 'DELAYED' ? (
          <p className="text-small font-semibold text-warning">{copy.delayed}</p>
        ) : null}
      </header>

      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {flight.fares.map((fare) => (
          <Fare
            key={fare.classCode}
            fare={fare}
            flight={flight}
            passengers={passengers}
            open={open === fare.classCode}
            detailsId={detailsId}
            onToggle={() => {
              setOpen(open === fare.classCode ? null : fare.classCode);
            }}
          />
        ))}
      </ul>
      <div id={detailsId}>
        {openFare ? (
          <FareDetails offer={openFare} rules={fareClasses.find((c) => c.code === openFare.classCode)} />
        ) : null}
      </div>
    </article>
  );
}
