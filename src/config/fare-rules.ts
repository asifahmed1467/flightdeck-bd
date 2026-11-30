/** Cancel and change rules per fare class, shared by the server and the mocks. Integer poisha only. */
import type { CabinClass } from '../contracts/common';
import type { FareClass } from '../contracts/flight';

export type FareRule = Pick<FareClass, 'code' | 'changeFeePoisha' | 'refundable'>;

export type RuledPassenger = {
  classCode: CabinClass;
  seatNo: string | null;
  /** This passenger's share of the total; null if it was never recorded. */
  farePoisha: number | null;
};

const ruleOf = (rules: readonly FareRule[], code: CabinClass) => {
  const rule = rules.find((r) => r.code === code);
  if (!rule) throw new RangeError(`No fare rules for ${code}`);
  return rule;
};

/** Every seated passenger's fare is refundable (lap infants follow the adults). */
export function allRefundable(rules: readonly FareRule[], travellers: readonly RuledPassenger[]): boolean {
  return travellers.every((p) => !p.seatNo || ruleOf(rules, p.classCode).refundable);
}

/** One change fee per seated passenger; null if any of their fares cannot be changed. */
export function changeFeeOf(
  rules: readonly FareRule[],
  travellers: readonly RuledPassenger[],
): number | null {
  let total = 0;
  for (const p of travellers) {
    if (!p.seatNo) continue;
    const fee = ruleOf(rules, p.classCode).changeFeePoisha;
    if (fee === null) return null;
    total += fee;
  }
  return total;
}

type CancelInput = {
  rules: readonly FareRule[];
  travellers: readonly RuledPassenger[];
  totalPoisha: number;
  /** The airline cancelled: everything comes back, whatever the fare. */
  flightCancelled: boolean;
};

/** Null when a mixed booking has no recorded shares, so the refund cannot be worked out. */
export function cancelTerms({ rules, travellers, totalPoisha, flightCancelled }: CancelInput) {
  const terms = (refundPoisha: number) => ({
    refundPoisha,
    forfeitedPoisha: totalPoisha - refundPoisha,
    flightCancelled,
  });
  if (flightCancelled || allRefundable(rules, travellers)) return terms(totalPoisha);
  let refund = 0;
  for (const p of travellers) {
    if (!p.seatNo || !ruleOf(rules, p.classCode).refundable) continue;
    if (p.farePoisha === null) return null;
    refund += p.farePoisha;
  }
  return terms(Math.min(refund, totalPoisha));
}

type ChangeInput = Omit<CancelInput, 'totalPoisha'> & { oldTotalPoisha: number; newTotalPoisha: number };

/** Null when the fares do not allow a change. The fee and any dearer fare are due, never netted. */
export function changeTerms(input: ChangeInput) {
  const { rules, travellers, flightCancelled, oldTotalPoisha, newTotalPoisha } = input;
  const feePoisha = flightCancelled ? 0 : changeFeeOf(rules, travellers);
  if (feePoisha === null) return null;
  const fareDifferencePoisha = newTotalPoisha - oldTotalPoisha;
  // After an airline cancellation the passenger is not charged a higher fare either.
  const duePoisha = flightCancelled ? 0 : feePoisha + Math.max(0, fareDifferencePoisha);
  const refunds = flightCancelled || allRefundable(rules, travellers);
  const refundPoisha = refunds ? Math.max(0, -fareDifferencePoisha) : 0;
  const outcome = duePoisha > 0 ? ('MANUAL_REVIEW' as const) : ('APPLIED' as const);
  return { feePoisha, fareDifferencePoisha, duePoisha, refundPoisha, outcome };
}
