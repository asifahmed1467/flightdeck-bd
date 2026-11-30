/** The server's price for a set of travellers on one flight, and each traveller's share of it. */
import { bookingPrice, infantFarePoisha } from '../../config/booking-price';
import type { CabinClass } from '../../contracts/common';
import { AppError } from '../errors';
import type { FlightData } from '../search/repository';
import { summaryOf } from '../seats/view';

export function priceTravellers(
  data: FlightData,
  now: Date,
  travellers: readonly { seatNo: string | null; classCode: CabinClass }[],
) {
  const offers = new Map(summaryOf(data, now).fares.map((f) => [f.classCode, f.adult]));
  const infant = infantFarePoisha(Math.min(...data.record.classes.map((c) => c.basePoisha)));
  const priced = travellers.map((t) => {
    if (!t.seatNo) return null;
    const offer = offers.get(t.classCode);
    if (!offer) throw new AppError('INTERNAL', { cause: new Error(`No ${t.classCode} fare`) });
    return offer;
  });
  const seated = priced.flatMap((p) => p ?? []);
  return {
    price: bookingPrice(seated, travellers.length - seated.length, infant),
    fares: priced.map((p) => p?.totalPoisha ?? infant),
  };
}
