// Shared by client and server code: no server imports.
const BANGLA_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

/**
 * The reader's choice of Western digits in Bangla text (nk_numerals=latn). Set only in the
 * browser; on the server it stays false, so one request never affects another.
 */
let preferLatin = false;
export function setLatinDigits(value: boolean): void {
  preferLatin = value;
}

/** Turns Bangla digits (e.g. from Intl) into Western ones when the reader prefers those. */
export function preferredDigits(text: string): string {
  return preferLatin ? text.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6)) : text;
}

/** Replaces ASCII digits 0-9 with Bangla digits; everything else is unchanged. */
export function toBanglaDigits(text: string): string {
  if (preferLatin) return text;
  return text.replace(/[0-9]/g, (digit) => BANGLA_DIGITS[Number(digit)] ?? digit);
}
