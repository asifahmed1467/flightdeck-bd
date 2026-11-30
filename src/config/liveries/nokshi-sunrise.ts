import { fuselageTexture, stitchAttrs, tailTexture, TAIL_SIZE } from './svg';
import type { Livery } from './types';

const c = {
  primary: '#b8432a',
  secondary: '#0b5a43',
  body: '#f8f1e4',
  stitch: '#f2c14e',
  engine: '#ddd3c2',
  window: '#231a16',
} as const;

const s = TAIL_SIZE;
const cx = s * 0.66;
const cy = s * 0.78;

/** A rising sun of concentric stitched arcs with stitched rays. */
const arcs = [26, 50, 74]
  .map((r) => `<path d="M${cx - r} ${cy}a${r} ${r} 0 0 1 ${2 * r} 0" ${stitchAttrs(c.stitch, 5, '10 7')}/>`)
  .join('');
const rays = [-60, -30, 0, 30, 60]
  .map((deg) => {
    const a = ((deg - 90) * Math.PI) / 180;
    const [x1, y1] = [cx + Math.cos(a) * 88, cy + Math.sin(a) * 88];
    const [x2, y2] = [cx + Math.cos(a) * 118, cy + Math.sin(a) * 118];
    return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}" ${stitchAttrs(c.stitch, 5, '8 6')}/>`;
  })
  .join('');

export const nokshiSunrise: Livery = {
  id: 'nokshi-sunrise',
  name: { en: 'Nokshi Sunrise', bn: 'নকশি সূর্যোদয়' },
  ...c,
  texture: {
    fuselage: fuselageTexture(c),
    tail: tailTexture(c.primary, c.secondary, arcs + rays),
  },
};
