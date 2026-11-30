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
