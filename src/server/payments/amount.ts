/** Gateway amounts are decimal taka strings; ours are integer poisha. No floats either way. */
export function toGatewayAmount(poisha: number): string {
  if (!Number.isSafeInteger(poisha) || poisha < 0) throw new RangeError('Amount must be integer poisha');
  const rest = String(poisha % 100).padStart(2, '0');
  return `${(poisha - (poisha % 100)) / 100}.${rest}`;
}

/** "5729", "5729.5", "5729.00" -> poisha. Null for anything else, including sub-poisha digits. */
export function fromGatewayAmount(value: unknown): number | null {
  const text = typeof value === 'number' ? String(value) : value;
  if (typeof text !== 'string') return null;
  const match = /^(\d{1,12})(?:\.(\d{1,2})0*)?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}
