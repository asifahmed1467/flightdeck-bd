/**
 * SSLCommerz: hosted checkout session (v4), order validation API and transaction query API. Field
 * names follow their published integration guide and are unverified against the sandbox. The store
 * password travels in form bodies and query strings, so request URLs are never logged.
 */
import { z } from 'zod';

import { env, type EnvOf } from '../../env';
import { AppError } from '../errors';
import { type RetryOptions, withRetry } from '../resilience';
import { fromGatewayAmount, toGatewayAmount } from './amount';
import type { GatewayTransaction, PaymentProvider } from './provider';

const HOSTS = { sandbox: 'https://sandbox.sslcommerz.com', live: 'https://securepay.sslcommerz.com' };
const SESSION_PATH = '/gwprocess/v4/api.php';
const VALIDATION_PATH = '/validator/api/validationserverAPI.php';
const QUERY_PATH = '/validator/api/merchantTransIDvalidationAPI.php';
const TIMEOUT_MS = 8000;

const SessionReplySchema = z.looseObject({
  status: z.string(),
  GatewayPageURL: z.string().optional(),
  sessionkey: z.string().optional(),
});

const TransactionSchema = z.looseObject({
  status: z.string(),
  tran_id: z.string().optional(),
  val_id: z.string().optional(),
  amount: z.union([z.string(), z.number()]).optional(),
  currency: z.string().optional(),
  currency_type: z.string().optional(),
  currency_amount: z.union([z.string(), z.number()]).optional(),
  risk_level: z.union([z.string(), z.number()]).optional(),
  bank_tran_id: z.string().optional(),
});

const QueryReplySchema = z.looseObject({
  APIConnect: z.string(),
  element: z.array(TransactionSchema).optional(),
});

const STATUS: Partial<Record<string, GatewayTransaction['status']>> = {
  VALID: 'VALID',
  VALIDATED: 'VALID',
  FAILED: 'FAILED',
  EXPIRED: 'FAILED',
  UNATTEMPTED: 'FAILED',
  CANCELLED: 'CANCELLED',
  PENDING: 'PENDING',
};

function toTransaction(raw: z.infer<typeof TransactionSchema>): GatewayTransaction {
  return {
    status: STATUS[raw.status.toUpperCase()] ?? 'INVALID',
    tranId: raw.tran_id ?? null,
    valId: raw.val_id || null,
    // `currency_type`/`currency_amount` are what was asked for; `amount` is the BDT figure. We
    // only sell in BDT, so the requested pair must match exactly.
    amountPoisha: fromGatewayAmount(raw.currency_amount ?? raw.amount),
    currency: raw.currency_type ?? raw.currency ?? null,
    risky: String(raw.risk_level ?? '0') === '1',
    bankTranId: raw.bank_tran_id ?? null,
  };
}

export type SslcommerzOptions = {
  config?: () => EnvOf<'payments'>;
  http?: (url: string, init: RequestInit) => Promise<Response>;
  retry?: RetryOptions;
};

export function createSslcommerz({
  config = () => env.get('payments'),
  http = (url, init) => fetch(url, init),
  retry,
}: SslcommerzOptions = {}): PaymentProvider {
  const settings = () => {
    const { SSLCZ_STORE_ID: id, SSLCZ_STORE_PASSWORD: password, SSLCZ_IS_LIVE: live } = config();
    return { id, password, host: live ? HOSTS.live : HOSTS.sandbox };
  };

  async function call<T>(operation: string, schema: z.ZodType<T>, url: string, init: RequestInit) {
    try {
      const response = await http(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) throw new Error(`status ${response.status}`);
      return schema.parse(await response.json());
    } catch (error) {
      // The original error may quote the URL, which carries the store password.
      const reason = error instanceof Error ? error.name : 'unknown';
      throw new AppError('UPSTREAM_UNAVAILABLE', {
        cause: new Error(`SSLCommerz ${operation} failed (${reason})`),
        retryAfterSeconds: 10,
      });
    }
  }

  /** Reads are safe to retry. */
  function read<T>(operation: string, schema: z.ZodType<T>, path: string, query: Record<string, string>) {
    const { id, password, host } = settings();
    const params = new URLSearchParams({ ...query, store_id: id, store_passwd: password, format: 'json' });
    const url = `${host}${path}?${params.toString()}`;
    return withRetry(() => call(operation, schema, url, { method: 'GET' }), {
      retries: 2,
      deadlineMs: TIMEOUT_MS,
      ...retry,
    });
  }

  return {
    name: 'sslcommerz',
    assertConfigured() {
      settings();
    },

    // Not retried: a second call could open a second session for one transaction id.
    async createSession(request) {
      const { id, password, host } = settings();
      const body = new URLSearchParams({
        store_id: id,
        store_passwd: password,
        total_amount: toGatewayAmount(request.amountPoisha),
        currency: request.currency,
        tran_id: request.tranId,
        success_url: request.successUrl,
        fail_url: request.failUrl,
        cancel_url: request.cancelUrl,
        ipn_url: request.ipnUrl,
        cus_name: request.customer.name,
        cus_email: request.customer.email,
        cus_phone: request.customer.phone,
        // Required by the API; we do not collect postal addresses.
        cus_add1: 'Dhaka',
        cus_city: 'Dhaka',
        cus_country: 'Bangladesh',
        shipping_method: 'NO',
        num_of_item: '1',
        product_name: request.productName,
        product_category: 'Air ticket',
        product_profile: 'general',
      });
      const reply = await call('session', SessionReplySchema, `${host}${SESSION_PATH}`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });
      const url = reply.GatewayPageURL;
      if (reply.status.toUpperCase() !== 'SUCCESS' || !url?.startsWith('https://')) {
        throw new AppError('UPSTREAM_UNAVAILABLE', {
          cause: new Error('SSLCommerz refused the session'),
          retryAfterSeconds: 10,
        });
      }
      return { redirectUrl: url, sessionKey: reply.sessionkey ?? null };
    },

    async validate(valId) {
      return toTransaction(await read('validation', TransactionSchema, VALIDATION_PATH, { val_id: valId }));
    },

    async findByTranId(tranId) {
      const reply = await read('query', QueryReplySchema, QUERY_PATH, { tran_id: tranId });
      if (reply.APIConnect !== 'DONE') {
        throw new AppError('UPSTREAM_UNAVAILABLE', { cause: new Error('SSLCommerz query not accepted') });
      }
      return (reply.element ?? []).map(toTransaction);
    },
  };
}
