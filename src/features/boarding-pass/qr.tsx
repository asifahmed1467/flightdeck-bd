import { encode } from 'uqr';

/** QR modules including the quiet zone; true = dark. */
export function qrModules(value: string): boolean[][] {
  return encode(value, { ecc: 'M', border: 4 }).data;
}

/** The signed token as a real, scannable QR code: always black on white. */
export function QrCode({ value, label }: { value: string; label: string }) {
  const modules = qrModules(value);
  const path = modules
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${String(x)} ${String(y)}h1v1h-1z` : '')))
    .join('');
  return (
    <svg
      viewBox={`0 0 ${String(modules.length)} ${String(modules.length)}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className="aspect-square w-full max-w-56 rounded-control"
    >
      <rect width="100%" height="100%" fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
