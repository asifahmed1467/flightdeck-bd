/** Pure search state: URL parameters, passenger rules and date maths. */
import { addDays, SCHEDULE_DAYS } from '@/config/schedule';
import { DateKeySchema, IataSchema, type Iata } from '@/contracts/common';
import { MAX_PASSENGERS, type PassengerCounts } from '@/contracts/search';

export const STRIP_DAYS = 30;

export interface SearchForm extends PassengerCounts {
  from: Iata;
  to: Iata;
  /** Dhaka calendar day, YYYY-MM-DD. */
  date: string;
}

export const lastDate = (today: string) => addDays(today, SCHEDULE_DAYS - 1);

/** Keeps a date inside [today, last scheduled day]. Anything unreadable becomes today. */
export function clampDate(value: string | null, today: string): string {
  if (!value || !DateKeySchema.safeParse(value).success || value < today) return today;
  const last = lastDate(today);
  return value > last ? last : value;
}

const count = (value: string | null, fallback: number) => {
  const n = Number(value ?? fallback);
  return Number.isInteger(n) && n >= 0 && n <= MAX_PASSENGERS ? n : fallback;
};

/** Applies the passenger rules: 1+ adults, at most 9 seated, one lap infant per adult. */
export function normalisePassengers(p: PassengerCounts): PassengerCounts {
  const adults = Math.min(MAX_PASSENGERS, Math.max(1, p.adults));
  const children = Math.min(MAX_PASSENGERS - adults, Math.max(0, p.children));
  const infants = Math.min(adults, Math.max(0, p.infants));
  return { adults, children, infants };
}

export function passengersFromParams(params: URLSearchParams): PassengerCounts {
  return normalisePassengers({
    adults: count(params.get('adults'), 1),
    children: count(params.get('children'), 0),
    infants: count(params.get('infants'), 0),
  });
}

/** `searched` is true once the URL carries a route, so results should load. */
export function formFromParams(params: URLSearchParams, today: string) {
  const from = IataSchema.safeParse(params.get('from'));
  const to = IataSchema.safeParse(params.get('to'));
  const origin = from.success ? from.data : 'DAC';
  const form: SearchForm = {
    from: origin,
    to: to.success ? to.data : origin === 'CXB' ? 'DAC' : 'CXB',
    date: clampDate(params.get('date'), today),
    ...passengersFromParams(params),
  };
  return { form, searched: from.success && to.success };
}

export function passengerQuery({ adults, children, infants }: PassengerCounts): string {
  return new URLSearchParams({
    adults: String(adults),
    children: String(children),
    infants: String(infants),
  }).toString();
}

export function searchQuery(form: SearchForm): string {
  const route = new URLSearchParams({ from: form.from, to: form.to, date: form.date }).toString();
  return `${route}&${passengerQuery(form)}`;
}

/** Choosing the other end's airport swaps the two, so they are never the same. */
export function withAirport(form: SearchForm, end: 'from' | 'to', value: Iata): SearchForm {
  const other = end === 'from' ? 'to' : 'from';
  return { ...form, [end]: value, ...(form[other] === value ? { [other]: form[end] } : {}) };
}

/** The 30-day window shown in the fare strip: from today, or around a later date. */
export function stripStart(date: string, today: string): string {
  if (date <= addDays(today, STRIP_DAYS - 1)) return today;
  const latest = addDays(lastDate(today), 1 - STRIP_DAYS);
  const centred = addDays(date, -STRIP_DAYS / 2);
  return centred > latest ? latest : centred;
}
