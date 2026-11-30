import type { PaymentStatusResponse } from '@/contracts/payment';

export type ResultKind =
  'processing' | 'success' | 'failed' | 'cancelled' | 'expired' | 'review' | 'refunded';

/** The server's answer, never the `outcome` in the return URL, decides what is shown. */
export function resultKind(status: PaymentStatusResponse | null): ResultKind {
  if (!status) return 'processing';
  const { bookingStatus, paymentStatus } = status;
  if (bookingStatus === 'CONFIRMED') return 'success';
  if (paymentStatus === 'REVIEW') return 'review';
  if (paymentStatus === 'REFUNDED') return 'refunded';
  if (bookingStatus === 'EXPIRED') return 'expired';
  if (bookingStatus === 'CANCELLED' || paymentStatus === 'CANCELLED') return 'cancelled';
  if (paymentStatus === 'FAILED') return 'failed';
  return 'processing';
}
