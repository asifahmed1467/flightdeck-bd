/**
 * AES-256-GCM for passenger document numbers. Stored as `v1.<iv>.<tag>.<ciphertext>`
 * (base64url). `context` (the passenger id) is authenticated, so a value cannot be moved to
 * another row. The key is 32 bytes, base64 (DOC_ENCRYPTION_KEY).
 */
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';

const VERSION = 'v1';
const IV_BYTES = 12;
const TAG_BYTES = 16;

const keyOf = (base64Key: string) => Buffer.from(base64Key, 'base64');

export function encryptText(plain: string, context: string, base64Key: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', keyOf(base64Key), iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(Buffer.from(context));
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [VERSION, ...[iv, cipher.getAuthTag(), data].map((part) => part.toString('base64url'))].join('.');
}

/** Throws if the value was altered, belongs to another context or was sealed with another key. */
export function decryptText(sealed: string, context: string, base64Key: string): string {
  const [version, iv, tag, data] = sealed.split('.');
  if (version !== VERSION || !iv || !tag || data === undefined) throw new Error('Unreadable ciphertext');
  const decipher = createDecipheriv('aes-256-gcm', keyOf(base64Key), Buffer.from(iv, 'base64url'), {
    authTagLength: TAG_BYTES,
  });
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
}

/** Keyed fingerprint, for hashing input that contains low-entropy secrets. */
export function keyedHash(value: string, base64Key: string): string {
  return createHmac('sha256', keyOf(base64Key)).update(value).digest('base64url');
}
