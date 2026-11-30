/**
 * Livery registry. Client-safe and free of three.js: 3D code turns the SVG
 * textures into GPU textures itself; the 2.5D fallback uses the colours.
 * See README.md in this folder before adding a livery.
 */
import { nokshiLotus } from './nokshi-lotus';
import { nokshiRiver } from './nokshi-river';
import { nokshiSunrise } from './nokshi-sunrise';
import { liveryIds, type Livery, type LiveryId } from './types';

export { liveryIds, type Livery, type LiveryId, type SvgTexture } from './types';
export { svgDataUrl } from './svg';

export const liveries: Readonly<Record<LiveryId, Livery>> = {
  'nokshi-lotus': nokshiLotus,
  'nokshi-river': nokshiRiver,
  'nokshi-sunrise': nokshiSunrise,
};

export function isLiveryId(value: unknown): value is LiveryId {
  return typeof value === 'string' && (liveryIds as readonly string[]).includes(value);
}

export function getLivery(id: LiveryId): Livery {
  return liveries[id];
}
