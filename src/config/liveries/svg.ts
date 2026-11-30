/** Tiny helpers for authoring livery textures as SVG strings. */

import type { SvgTexture } from './types';

export const FUSELAGE_W = 512;
export const FUSELAGE_H = 1024;
export const TAIL_SIZE = 256;

/** A running-stitch (dashed) stroke attribute set. */
export function stitchAttrs(color: string, width = 4, dash = '14 10'): string {
  return `fill="none" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}" stroke-linecap="round"`;
}

export function svgDoc(width: number, height: number, body: string): SvgTexture {
  return {
    width,
    height,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`,
  };
}

/** Rows of cabin windows on both sides of the fuselage wrap. */
function windows(color: string): string {
  let out = '';
  for (const cx of [FUSELAGE_W * 0.25, FUSELAGE_W * 0.75]) {
    for (let y = 150; y <= 900; y += 38) {
      out += `<rect x="${cx - 8}" y="${y}" width="16" height="22" rx="7" fill="${color}"/>`;
    }
  }
  return out;
}

export interface FuselageColours {
  body: string;
  primary: string;
  secondary: string;
  stitch: string;
  window: string;
}

/**
 * Shared fuselage layout: body paint, belly band in the primary colour,
 * cheatlines in the secondary colour with a running stitch beside them,
 * and window rows. `extra` adds the livery's own motif.
 */
export function fuselageTexture(c: FuselageColours, extra = ''): SvgTexture {
  const w = FUSELAGE_W;
  const h = FUSELAGE_H;
  const belly = `<rect x="${w * 0.38}" y="0" width="${w * 0.24}" height="${h}" fill="${c.primary}"/>`;
  const cheat = [w * 0.34, w * 0.645]
    .map((x) => `<rect x="${x}" y="0" width="${w * 0.016}" height="${h}" fill="${c.secondary}"/>`)
    .join('');
  const stitches = [w * 0.318, w * 0.682]
    .map((x) => `<path d="M${x} 40V${h - 40}" ${stitchAttrs(c.stitch, 4)}/>`)
    .join('');
  return svgDoc(
    w,
    h,
    `<rect width="${w}" height="${h}" fill="${c.body}"/>${belly}${cheat}${stitches}${windows(c.window)}${extra}`,
  );
}

/** Tail fin base: primary fill and a secondary leading-edge band. `motif` is drawn on top. */
export function tailTexture(primary: string, secondary: string, motif: string): SvgTexture {
  const s = TAIL_SIZE;
  // Leading edge runs from the root front (0, s) to the tip (0.55s, 0).
  const band = `<path d="M-10 ${s} L${s * 0.55 - 10} 0 L${s * 0.55 + 22} 0 L22 ${s}Z" fill="${secondary}"/>`;
  return svgDoc(s, s, `<rect width="${s}" height="${s}" fill="${primary}"/>${band}${motif}`);
}

/** data: URL for an SVG texture (usable by <img>, CSS and three.js loaders, no network). */
export function svgDataUrl(texture: SvgTexture): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(texture.svg)}`;
}
