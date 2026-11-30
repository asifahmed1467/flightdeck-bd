import type { BoardingPassResponse } from '@/contracts/boarding-pass';
import type { Locale } from '@/i18n/config';
import { brandName, type Dictionary } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { formatDhakaDate, formatDhakaTime } from '@/lib/time';

export type PassPassenger = BoardingPassResponse['passengers'][number];

export interface PassText {
  brand: string;
  /** Airport codes, e.g. DAC and CXB. */
  from: string;
  to: string;
  fromCity: string;
  toCity: string;
  fields: ReadonlyArray<{ label: string; value: string }>;
}

/** Everything printed on one pass, shared by the on-screen card and the saved image. */
export function passText(
  data: BoardingPassResponse,
  passenger: PassPassenger,
  locale: Locale,
  t: Dictionary,
): PassText {
  const { flight } = data;
  const copy = t.pass;
  const digits = (value: string | number) => localDigits(value, locale);
  return {
    brand: brandName(locale),
    from: flight.origin.iata,
    to: flight.destination.iata,
    fromCity: flight.origin.city[locale],
    toCity: flight.destination.city[locale],
    fields: [
      { label: copy.passenger, value: passenger.fullName },
      { label: copy.flight, value: digits(flight.flightNo) },
      { label: copy.date, value: formatDhakaDate(flight.depAt, locale) },
      { label: copy.seat, value: passenger.seatNo ? digits(passenger.seatNo) : copy.noSeat },
      { label: copy.departs, value: formatDhakaTime(flight.depAt, locale) },
      { label: copy.arrives, value: formatDhakaTime(flight.arrAt, locale) },
      { label: copy.boarding, value: formatDhakaTime(flight.boardingAt, locale) },
      { label: copy.gateCloses, value: formatDhakaTime(flight.gateClosesAt, locale) },
      { label: copy.gate, value: flight.gate ? digits(flight.gate) : copy.gateTba },
      { label: copy.cabin, value: copy.classes[passenger.classCode] },
      {
        label: copy.group,
        value: passenger.boardingGroup === 'PRIORITY' ? copy.priority : digits(passenger.boardingGroup),
      },
      { label: copy.sequence, value: digits(passenger.sequence) },
      { label: copy.reference, value: data.pnr },
    ],
  };
}
