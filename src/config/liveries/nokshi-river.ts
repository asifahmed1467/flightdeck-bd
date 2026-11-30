import { fuselageTexture, stitchAttrs, tailTexture, TAIL_SIZE } from './svg';
import type { Livery } from './types';

const c = {
  primary: '#1d5872',
  secondary: '#d99a1e',
  body: '#f4f4ef',
  stitch: '#f4f4ef',
  engine: '#cfd6d8',
  window: '#14232b',
} as const;

const s = TAIL_SIZE;

/** Braided delta channels as stitched waves, with a small kantha fish. */
const waves = [0.38, 0.55, 0.72]
  .map((t) => {
    const y = s * t;
    return `<path d="M${s * 0.2} ${y}q24-18 48 0t48 0t48 0t48 0" ${stitchAttrs(c.stitch, 5, '10 7')}/>`;
  })
  .join('');
const fish = `<path d="M${s * 0.5} ${s * 0.86}c18-14 40-14 56 0c-16 14-38 14-56 0Zm56 0l14-10v20Z" ${stitchAttrs(c.secondary, 4, '7 5')}/>`;

export const nokshiRiver: Livery = {
  id: 'nokshi-river',
  name: { en: 'Nokshi River', bn: 'নকশি নদী' },
  ...c,
  texture: {
    fuselage: fuselageTexture(c),
    tail: tailTexture(c.primary, c.secondary, waves + fish),
  },
};
