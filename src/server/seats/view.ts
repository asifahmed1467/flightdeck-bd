/** Pure: turns one flight's data plus the current holds into prices, availability and seats. */
import { layoutSeats, type LayoutSeat } from '../../config/fleet';
import { createSeatScorer, midpointOf } from '../../config/seat-score';
import { buildFlightSummary, type FlightRecord } from '../../config/search-results';
import type { FlightDetail, FlightSummary } from '../../contracts/flight';
import type { Seat } from '../../contracts/seat-map';
import type { FlightData } from '../search/repository';

/** Takes held seats off `seatsLeft`. Sold seats are already counted; prices do not move. */
export function withoutHeld(
  record: FlightRecord,
  layout: FlightData['aircraftType']['layout'],
  sold: readonly string[],
  held: Iterable<string>,
): FlightRecord {
  const classOfRow = new Map(layout.rows.map((r) => [r.row, r.classCode]));
  const taken = new Set(sold);
  const unsold = [...held].filter((seatNo) => !taken.has(seatNo));
  return {
    ...record,
    classes: record.classes.map((c) => {
      const count = unsold.filter(
        (seatNo) => classOfRow.get(Number.parseInt(seatNo, 10)) === c.classCode,
      ).length;
      return { ...c, seatsLeft: Math.max(0, c.seatsLeft - count) };
    }),
  };
}

export function summaryOf(data: FlightData, now: Date, held: Iterable<string> = []): FlightSummary {
  const record = withoutHeld(data.record, data.aircraftType.layout, data.soldSeats, held);
  return buildFlightSummary(record, {
    now,
    fees: data.fees,
    holidaySurchargePct: data.holidaySurchargePct,
    seatsNeeded: 1,
  });
}

export function detailOf(data: FlightData, now: Date, held: Iterable<string>): FlightDetail {
  return {
    ...summaryOf(data, now, held),
    gate: data.gate,
    routeBearingDeg: data.bearingDeg,
    distanceKm: data.distanceKm,
    landmarks: data.landmarks,
  };
}

export type SeatBase = Omit<Seat, 'status'>;

/** Every seat of the flight with its score and the adult price of its class. */
export function seatsOf(data: FlightData, now: Date): SeatBase[] {
  const { layout } = data.aircraftType;
  const score = createSeatScorer({
    layout,
    bearingDeg: data.bearingDeg,
    depAt: new Date(data.record.depAt),
    blockMinutes: data.record.blockMinutes,
    midpoint: midpointOf(data.origin, data.destination),
    landmarks: data.landmarks,
  });
  const prices = new Map(summaryOf(data, now).fares.map((f) => [f.classCode, f.adult.totalPoisha]));
  return layoutSeats(layout).map((seat: LayoutSeat) => {
    const pricePoisha = prices.get(seat.classCode);
    if (pricePoisha === undefined) throw new RangeError(`No ${seat.classCode} fare on ${data.record.id}`);
    const { seatNo, row, column, classCode, side, features } = seat;
    return { seatNo, row, column, classCode, side, features, score: score(seat), pricePoisha };
  });
}

/** Up to 3 free seats close to the lost one: same class first, then similar score and row. */
export function suggestSeats(seats: readonly SeatBase[], lost: string, unavailable: ReadonlySet<string>) {
  const target = seats.find((s) => s.seatNo === lost);
  if (!target) return [];
  const distance = (seat: SeatBase) =>
    (seat.classCode === target.classCode ? 0 : 1000) +
    Math.abs(seat.score.score - target.score.score) +
    2 * Math.abs(seat.row - target.row);
  return seats
    .filter((s) => !unavailable.has(s.seatNo))
    .sort((a, b) => distance(a) - distance(b))
    .slice(0, 3)
    .map((s) => ({ seatNo: s.seatNo, score: s.score.score }));
}
