/** Pure checkout form state and the passenger rules. */
import {
  CreateBookingRequestSchema,
  type CreateBookingRequest,
  type PassengerType,
} from '@/contracts/booking';
import { isIssueKey, type IssueKey } from '@/contracts/issues';
import { MAX_PASSENGERS, type PassengerCounts } from '@/contracts/search';

export type DocChoice = '' | 'NID' | 'PASSPORT' | 'BIRTH_CERT';

export interface PassengerDraft {
  id: string;
  type: PassengerType;
  fullName: string;
  dob: string;
  docType: DocChoice;
  docNumber: string;
  /** Held seat; infants have none. */
  seatNo: string | null;
}

export interface ContactDraft {
  email: string;
  phone: string;
}

/** Keys are issue paths, e.g. "passengers.0.dob" or "contact.phone". */
export type FormErrors = Partial<Record<string, IssueKey>>;

export const blankPassenger = (type: PassengerType, seatNo: string | null): PassengerDraft => ({
  id: crypto.randomUUID(),
  type,
  fullName: '',
  dob: '',
  docType: '',
  docNumber: '',
  seatNo,
});

/** One passenger per held seat (adults first), then the lap infants asked for in search. */
export function initialPassengers(seatNos: readonly string[], counts: PassengerCounts): PassengerDraft[] {
  const children = Math.min(counts.children, Math.max(0, seatNos.length - 1));
  const adults = seatNos.length - children;
  const seated = seatNos.map((seatNo, i) => blankPassenger(i < adults ? 'ADT' : 'CHD', seatNo));
  const infants = Math.min(counts.infants, adults);
  return [...seated, ...Array.from({ length: infants }, () => blankPassenger('INF', null))];
}

/** Whole years between two "YYYY-MM-DD" days. */
export function ageOn(dob: string, day: string): number {
  const years = Number(day.slice(0, 4)) - Number(dob.slice(0, 4));
  return day.slice(5) < dob.slice(5) ? years - 1 : years;
}

const AGE_LIMIT = { INF: 2, CHD: 12 } as const;

export function validateBooking(
  holdId: string,
  passengers: readonly PassengerDraft[],
  contact: ContactDraft,
  days: { today: string; departure: string },
): { errors: FormErrors; request: CreateBookingRequest | null } {
  const request: CreateBookingRequest = {
    holdId,
    passengers: passengers.map((p) => ({
      type: p.type,
      fullName: p.fullName.trim(),
      ...(p.dob ? { dob: p.dob } : {}),
      ...(p.docType && p.docNumber.trim()
        ? { document: { type: p.docType, number: p.docNumber.trim() } }
        : {}),
      ...(p.seatNo ? { seatNo: p.seatNo } : {}),
    })),
    contact: { email: contact.email, phone: contact.phone },
  };
  const errors: FormErrors = {};
  const add = (path: string, key: IssueKey) => {
    errors[path] ??= key;
  };

  const parsed = CreateBookingRequestSchema.safeParse(request);
  if (!parsed.success) {
    for (const problem of parsed.error.issues) {
      const path = problem.path.join('.');
      if (path === 'contact.email') add(path, 'contact.email.invalid');
      else if (path.endsWith('document.number')) add(path, 'passenger.document.invalid');
      else if (isIssueKey(problem.message)) add(path, problem.message);
    }
  }
  passengers.forEach((p, i) => {
    if (!p.fullName.trim()) add(`passengers.${i}.fullName`, 'passenger.fullName.required');
    if (p.docType && !p.docNumber.trim())
      add(`passengers.${i}.document.number`, 'passenger.document.invalid');
    if (!p.dob) {
      if (p.type !== 'ADT') add(`passengers.${i}.dob`, 'passenger.dob.invalid');
      return;
    }
    const tooOld = p.type !== 'ADT' && ageOn(p.dob, days.departure) >= AGE_LIMIT[p.type];
    if (p.dob > days.today || tooOld) add(`passengers.${i}.dob`, 'passenger.dob.invalid');
  });

  const count = (type: PassengerType) => passengers.filter((p) => p.type === type).length;
  if (count('ADT') < 1) add('passengers', 'search.adults.min');
  if (count('ADT') + count('CHD') > MAX_PASSENGERS) add('passengers', 'passenger.count.max');
  if (count('INF') > count('ADT')) add('passengers', 'search.infants.perAdult');

  return { errors, request: Object.keys(errors).length === 0 ? request : null };
}
