/** What a trip offers and where it is listed, shared by the server and the mocks. */
import type { Booking } from '../contracts/booking';
import type { Trip, TripsResponse } from '../contracts/trips';
import { allRefundable, changeFeeOf, type FareRule } from './fare-rules';
import { isBookable } from './search-results';

const isUnpaid = (status: Booking['status']) => status === 'HELD' || status === 'PENDING_PAYMENT';

type Extras = Pick<Trip, 'refunds' | 'pendingChange'>;

export function tripOf(booking: Booking, rules: readonly FareRule[], extras: Extras, now: Date): Trip {
  const { status, flight } = booking;
  const travellers = booking.passengers.map((p) => ({ ...p, farePoisha: null }));
  const changeFeePoisha = changeFeeOf(rules, travellers);
  const confirmed = status === 'CONFIRMED';
  const flightCancelled = flight.status === 'CANCELLED';
  const open = isBookable(flight, now);
  return {
    booking,
    actions: {
      pay: isUnpaid(status) && open,
      cancel: isUnpaid(status) || (confirmed && (open || flightCancelled)),
      change: confirmed && (flightCancelled || (open && changeFeePoisha !== null)),
      boardingPass: confirmed,
    },
    fareRules: { refundable: allRefundable(rules, travellers), changeFeePoisha },
    ...extras,
  };
}

/** Upcoming (live and not yet arrived, soonest first) and past (latest first). */
export function splitTrips(trips: readonly Trip[], now: Date): TripsResponse {
  const isUpcoming = ({ booking }: Trip) =>
    (isUnpaid(booking.status) || booking.status === 'CONFIRMED') &&
    Date.parse(booking.flight.arrAt) > now.getTime();
  const departure = (trip: Trip) => Date.parse(trip.booking.flight.depAt);
  return {
    upcoming: trips.filter(isUpcoming).sort((a, b) => departure(a) - departure(b)),
    past: trips.filter((t) => !isUpcoming(t)).sort((a, b) => departure(b) - departure(a)),
  };
}
