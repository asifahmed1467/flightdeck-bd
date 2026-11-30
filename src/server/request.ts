import { AppError } from './errors';

const MAX_BODY_CHARS = 16_000;

/** Reads a small JSON body; anything oversized or unparsable is a VALIDATION error. */
export async function readJson(req: Request): Promise<unknown> {
  const text = await req.text();
  const invalid = () =>
    new AppError('VALIDATION', { details: { issues: [{ path: '', code: 'invalid_type' }] } });
  if (text.length > MAX_BODY_CHARS) throw invalid();
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw invalid();
  }
}

/** Reads a small `application/x-www-form-urlencoded` body. Multipart forms are accepted too. */
export async function readForm(req: Request): Promise<Record<string, string>> {
  const invalid = () =>
    new AppError('VALIDATION', { details: { issues: [{ path: '', code: 'invalid_type' }] } });
  let entries: [string, unknown][];
  if (req.headers.get('content-type')?.startsWith('multipart/form-data')) {
    const form = await req.formData().catch(() => null);
    if (!form) throw invalid();
    entries = [...form];
  } else {
    const text = await req.text();
    if (text.length > MAX_BODY_CHARS) throw invalid();
    entries = [...new URLSearchParams(text)];
  }
  return Object.fromEntries(
    entries.flatMap(([key, value]) => (typeof value === 'string' ? [[key, value]] : [])),
  );
}
