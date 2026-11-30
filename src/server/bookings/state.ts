/**
 * Booking state machine: HELD -> PENDING_PAYMENT -> CONFIRMED | EXPIRED | CANCELLED.
 * One exception: money that arrives after expiry may revive an EXPIRED booking (EXPIRED ->
 * PENDING_PAYMENT -> CONFIRMED), and only after its seats were claimed again.
 * A CONFIRMED booking can be cancelled under its fare rules (refunds go to manual review); a
 * flight change keeps it CONFIRMED. CANCELLED is terminal.
 */
import type { BookingStatus } from '../../contracts/booking';
import { AppError } from '../errors';

const TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  HELD: ['PENDING_PAYMENT', 'EXPIRED', 'CANCELLED'],
  PENDING_PAYMENT: ['CONFIRMED', 'EXPIRED', 'CANCELLED'],
  CONFIRMED: ['CANCELLED'],
  EXPIRED: [],
  CANCELLED: [],
};

export type TransitionContext = { latePayment?: boolean };

/** Still waiting for money: holds seats, can be paid, cancelled or expired. */
export const OPEN_STATUSES = ['HELD', 'PENDING_PAYMENT'] as const satisfies readonly BookingStatus[];

export const isOpen = (status: BookingStatus) => (OPEN_STATUSES as readonly BookingStatus[]).includes(status);

export function canTransition(
  from: BookingStatus,
  to: BookingStatus,
  { latePayment = false }: TransitionContext = {},
): boolean {
  if (latePayment && from === 'EXPIRED' && to === 'PENDING_PAYMENT') return true;
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: BookingStatus, to: BookingStatus, context?: TransitionContext): void {
  if (!canTransition(from, to, context)) throw new AppError('INVALID_STATE');
}
