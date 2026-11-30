/** What the app needs from a payment gateway. SSLCommerz is the implementation. */
import type { z } from 'zod';

import type { PaymentProviderSchema } from '../../contracts/payment';

export type SessionRequest = {
  tranId: string;
  amountPoisha: number;
  currency: 'BDT';
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
  ipnUrl: string;
  customer: { name: string; email: string; phone: string };
  productName: string;
};

export type Session = { redirectUrl: string; sessionKey: string | null };

/** A transaction as the gateway itself reports it (never as a browser or webhook claims). */
export type GatewayTransaction = {
  status: 'VALID' | 'FAILED' | 'CANCELLED' | 'PENDING' | 'INVALID';
  tranId: string | null;
  valId: string | null;
  /** The amount in integer poisha; null when missing or unreadable. */
  amountPoisha: number | null;
  currency: string | null;
  /** The gateway asks for a manual review before delivering. */
  risky: boolean;
  bankTranId: string | null;
};

/** Network methods throw `AppError('UPSTREAM_UNAVAILABLE')` when the gateway cannot answer. */
export type PaymentProvider = {
  name: z.infer<typeof PaymentProviderSchema>;
  /** Throws `EnvError` without credentials, before anything is written. */
  assertConfigured: () => void;
  createSession: (request: SessionRequest) => Promise<Session>;
  validate: (valId: string) => Promise<GatewayTransaction>;
  findByTranId: (tranId: string) => Promise<GatewayTransaction[]>;
};
