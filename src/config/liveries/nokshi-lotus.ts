import { fuselageTexture, stitchAttrs, tailTexture, TAIL_SIZE } from './svg';
import type { Livery } from './types';

const c = {
  primary: '#0b5a43',
  secondary: '#c42b32',
  body: '#f6f2ea',
  stitch: '#d99a1e',
  engine: '#d9d3c7',
  window: '#1a2420',
} as const;

const s = TAIL_SIZE;
const cx = s * 0.62;
const cy = s * 0.55;

/** A kantha lotus: stitched petals around a stitched seed pod. */
const lotus = [
  `<path d="M${cx} ${cy - 62}c22 22 22 46 0 62c-22-16-22-40 0-62Z" ${stitchAttrs(c.stitch, 5, '10 7')}/>`,
  `<path d="M${cx} ${cy}c-30-4-52-22-58-48c30 0 50 20 58 48Z" ${stitchAttrs(c.stitch, 5, '10 7')}/>`,
  `<path d="M${cx} ${cy}c30-4 52-22 58-48c-30 0-50 20-58 48Z" ${stitchAttrs(c.stitch, 5, '10 7')}/>`,
  `<path d="M${cx - 66} ${cy + 14}h132" ${stitchAttrs(c.body, 5, '12 8')}/>`,
  `<circle cx="${cx}" cy="${cy + 40}" r="12" ${stitchAttrs(c.body, 4, '6 5')}/>`,
].join('');

export const nokshiLotus: Livery = {
  id: 'nokshi-lotus',
  name: { en: 'Nokshi Lotus', bn: 'নকশি পদ্ম' },
  ...c,
  texture: {
    fuselage: fuselageTexture(c),
    tail: tailTexture(c.primary, c.secondary, lotus),
  },
};
