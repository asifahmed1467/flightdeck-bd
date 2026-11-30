/** Request bodies are read with a hard size limit, so an oversized upload is never buffered. */
import { AppError } from './errors';

export const MAX_BODY_BYTES = 16_384;

const invalid = () =>
  new AppError('VALIDATION', { details: { issues: [{ path: '', code: 'invalid_type' }] } });

const tooLarge = () => new AppError('VALIDATION', { details: { issues: [{ path: '', code: 'too_big' }] } });

/** The raw body, rejected as soon as it is known to exceed the limit. */
async function readBytes(req: Request): Promise<Uint8Array<ArrayBuffer>> {
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) throw tooLarge();
  if (!req.body) return new Uint8Array();
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  // The length header can be absent or wrong, so count what actually arrives.
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw tooLarge();
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

/** Reads a small JSON body; anything oversized or unparsable is a VALIDATION error. */
export async function readJson(req: Request): Promise<unknown> {
  const text = decode(await readBytes(req));
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw invalid();
  }
}

/** Reads a small `application/x-www-form-urlencoded` body. Multipart forms are accepted too. */
export async function readForm(req: Request): Promise<Record<string, string>> {
  const bytes = await readBytes(req);
  const type = req.headers.get('content-type') ?? '';
  let entries: [string, unknown][];
  if (type.startsWith('multipart/form-data')) {
    const copy = new Response(bytes, { headers: { 'content-type': type } });
    const form = await copy.formData().catch(() => null);
    if (!form) throw invalid();
    entries = [...form];
  } else {
    entries = [...new URLSearchParams(decode(bytes))];
  }
  return Object.fromEntries(
    entries.flatMap(([key, value]) => (typeof value === 'string' ? [[key, value]] : [])),
  );
}
