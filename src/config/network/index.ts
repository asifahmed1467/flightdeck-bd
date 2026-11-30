/** Airports and domestic routes (approximate public coordinates): seed and mocks. Client-safe. */
import type { Iata } from '../../contracts/common';
import type { Airport, AirportRef, Landmark, Route } from '../../contracts/flight';

type Row = [Iata, string, string, string, string, number, number];

// prettier-ignore
const ROWS: Row[] = [
  ['DAC', 'Hazrat Shahjalal International Airport', 'হযরত শাহজালাল আন্তর্জাতিক বিমানবন্দর', 'Dhaka', 'ঢাকা', 23.8433, 90.3978],
  ['CGP', 'Shah Amanat International Airport', 'শাহ আমানত আন্তর্জাতিক বিমানবন্দর', 'Chattogram', 'চট্টগ্রাম', 22.2496, 91.8133],
  ['CXB', "Cox's Bazar Airport", 'কক্সবাজার বিমানবন্দর', "Cox's Bazar", 'কক্সবাজার', 21.4522, 91.9639],
  ['ZYL', 'Osmani International Airport', 'ওসমানী আন্তর্জাতিক বিমানবন্দর', 'Sylhet', 'সিলেট', 24.9632, 91.8668],
  ['JSR', 'Jashore Airport', 'যশোর বিমানবন্দর', 'Jashore', 'যশোর', 23.1838, 89.1608],
  ['RJH', 'Shah Makhdum Airport', 'শাহ মখদুম বিমানবন্দর', 'Rajshahi', 'রাজশাহী', 24.4372, 88.6165],
  ['SPD', 'Saidpur Airport', 'সৈয়দপুর বিমানবন্দর', 'Saidpur', 'সৈয়দপুর', 25.7592, 88.9089],
  ['BZL', 'Barishal Airport', 'বরিশাল বিমানবন্দর', 'Barishal', 'বরিশাল', 22.801, 90.3012],
];

export const AIRPORTS: readonly Airport[] = ROWS.map(([iata, en, bn, cityEn, cityBn, lat, lng]) => ({
  iata,
  name: { en, bn },
  city: { en: cityEn, bn: cityBn },
  lat,
  lng,
  tz: 'Asia/Dhaka',
}));

function airport(iata: Iata): Airport {
  const found = AIRPORTS.find((a) => a.iata === iata);
  if (!found) throw new RangeError(`Unknown airport ${iata}`);
  return found;
}

export function airportRef(iata: Iata): AirportRef {
  const { name, city } = airport(iata);
  return { iata, name, city };
}

const rad = (deg: number) => (deg * Math.PI) / 180;

function greatCircle(a: Airport, b: Airport): { distanceKm: number; bearingDeg: number } {
  const [p1, p2, dl] = [rad(a.lat), rad(b.lat), rad(b.lng - a.lng)];
  const h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return {
    distanceKm: Math.round(2 * 6371 * Math.asin(Math.sqrt(h))),
    bearingDeg: Math.round((Math.atan2(y, x) * 180) / Math.PI + 360) % 360,
  };
}

type Spoke = Exclude<Iata, 'DAC'>;

const sight = (
  id: string,
  en: string,
  bn: string,
  side: Landmark['side'],
  phase: Landmark['phase'],
  months: number[] = [],
): Landmark => ({ id, name: { en, bn }, side, phase, months });

/** Landmarks seen on the way from Dhaka to each other airport. */
const SPOKE_LANDMARKS: Record<Spoke, Landmark> = {
  CGP: sight('karnaphuli-river', 'Karnaphuli River', 'কর্ণফুলী নদী', 'left', 'descent'),
  CXB: sight('bay-of-bengal', 'Bay of Bengal', 'বঙ্গোপসাগর', 'right', 'descent'),
  ZYL: sight('sylhet-tea-gardens', 'Sylhet tea gardens', 'সিলেটের চা বাগান', 'left', 'descent'),
  JSR: sight('padma-river', 'Padma River', 'পদ্মা নদী', 'right', 'cruise'),
  RJH: sight('padma-river', 'Padma River', 'পদ্মা নদী', 'left', 'descent'),
  SPD: sight('kanchenjunga', 'Kanchenjunga', 'কাঞ্চনজঙ্ঘা', 'right', 'descent', [10, 11, 12, 1, 2]),
  BZL: sight('meghna-river', 'Meghna River', 'মেঘনা নদী', 'left', 'cruise'),
};

const SPOKES: Spoke[] = ['CGP', 'CXB', 'ZYL', 'JSR', 'RJH', 'SPD', 'BZL'];

/** Flying back, the same sight is on the other side, and a descent view becomes a climb view. */
const inbound = (l: Landmark): Landmark => ({
  ...l,
  side: l.side === 'left' ? 'right' : 'left',
  phase: l.phase === 'descent' ? 'climb' : l.phase,
});

function route(from: Iata, to: Iata, spoke: Spoke): Route {
  const { distanceKm, bearingDeg } = greatCircle(airport(from), airport(to));
  const jet = spoke === 'CGP' || spoke === 'CXB';
  const landmark = SPOKE_LANDMARKS[spoke];
  return {
    id: `${from}-${to}`,
    origin: airportRef(from),
    destination: airportRef(to),
    distanceKm,
    bearingDeg,
    blockMinutes: Math.round((distanceKm / (jet ? 8 : 6) + 22) / 5) * 5,
    aircraftTypeCode: jet ? 'JET-189' : spoke === 'ZYL' || spoke === 'SPD' ? 'TP-78' : 'TP-72',
    landmarks: [to === 'DAC' ? inbound(landmark) : landmark],
  };
}

export const ROUTES: readonly Route[] = SPOKES.flatMap((s) => [route('DAC', s, s), route(s, 'DAC', s)]);
