import { type ErrorEnvelope, REQUEST_ID_HEADER } from '@/contracts/errors';

import { type Locale, toAppError } from './errors';
import { captureException } from './observability';
import { assertSameOrigin } from './security/csrf';

export { REQUEST_ID_HEADER, type ErrorEnvelope };

export type ApiMeta = { requestId: string; locale: Locale };

type Handler<Ctx> = (req: Request, ctx: Ctx, meta: ApiMeta) => Response | Promise<Response>;

// Accept ids from our edge/proxy only if they are short and inert.
const SAFE_REQUEST_ID = /^[A-Za-z0-9_-]{8,64}$/;

function requestIdFor(req: Request): string {
  const incoming = req.headers.get(REQUEST_ID_HEADER);
  return incoming && SAFE_REQUEST_ID.test(incoming) ? incoming : crypto.randomUUID();
}

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.get('cookie');
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return undefined;
}

/** Locale for error messages: explicit header, then locale cookie, then Accept-Language. */
export function localeFor(req: Request): Locale {
  const explicit = req.headers.get('x-locale') ?? readCookie(req, 'locale') ?? readCookie(req, 'NEXT_LOCALE');
  if (explicit === 'bn' || explicit === 'en') return explicit;
  const accept = req.headers.get('accept-language')?.trim().toLowerCase() ?? '';
  return accept.startsWith('bn') ? 'bn' : 'en';
}

function withRequestId(res: Response, requestId: string): Response {
  try {
    res.headers.set(REQUEST_ID_HEADER, requestId);
    return res;
  } catch {
    // Immutable headers (e.g. Response.redirect): copy into a new response.
    const copy = new Response(res.body, res);
    copy.headers.set(REQUEST_ID_HEADER, requestId);
    return copy;
  }
}

/**
 * Wraps a route handler: assigns a request id, and turns anything thrown into the
 * `{ error: { code, message, requestId } }` envelope. Stack traces and internal messages
 * never reach the client; 5xx errors are logged and sent to Sentry with the request id.
 * State-changing requests must be same-origin; only server-to-server webhooks and bearer-token
 * crons may pass `{ csrf: false }`.
 */
export function withApi<Ctx = unknown>(handler: Handler<Ctx>, { csrf = true } = {}) {
  return async (req: Request, ctx: Ctx): Promise<Response> => {
    const requestId = requestIdFor(req);
    const locale = localeFor(req);
    try {
      if (csrf) assertSameOrigin(req);
      return withRequestId(await handler(req, ctx, { requestId, locale }), requestId);
    } catch (thrown) {
      const error = toAppError(thrown);
      if (error.status >= 500) {
        const original = error.code === 'INTERNAL' && error.cause !== undefined ? error.cause : error;
        console.error(`[api] ${error.code} requestId=${requestId}`, original);
        captureException(original, { requestId });
      }
      const body: ErrorEnvelope = {
        error: {
          code: error.code,
          message: error.safeMessage(locale),
          requestId,
          ...(error.details === undefined ? {} : { details: error.details }),
        },
      };
      const headers = new Headers({ 'cache-control': 'no-store', [REQUEST_ID_HEADER]: requestId });
      if (error.retryAfterSeconds !== undefined) {
        headers.set('retry-after', String(Math.ceil(error.retryAfterSeconds)));
      }
      return Response.json(body, { status: error.status, headers });
    }
  };
}
