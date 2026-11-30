/** Livery types. Client-safe; no three.js or browser imports. */

export const liveryIds = ['nokshi-lotus', 'nokshi-river', 'nokshi-sunrise'] as const;
export type LiveryId = (typeof liveryIds)[number];

type Hex = `#${string}`;

/** An SVG texture authored as a string (no network fetch, no files). */
export interface SvgTexture {
  width: number;
  height: number;
  svg: string;
}

export interface Livery {
  id: LiveryId;
  /** Display name per locale (white-label config, like the brand name). */
  name: { en: string; bn: string };
  /** Main livery colour: belly band and tail fin. */
  primary: Hex;
  /** Second livery colour: cheatline and leading-edge band. */
  secondary: Hex;
  /** Fuselage base paint. */
  body: Hex;
  /** Kantha thread colour of the running-stitch marks. */
  stitch: Hex;
  /** Engine nacelles and spinners. */
  engine: Hex;
  /** Cabin and cockpit windows. */
  window: Hex;
  texture: {
    /**
     * Fuselage wrap. x runs around the circumference (x = 0 and x = width
     * are the crown, width / 2 is the belly); y runs along the length,
     * nose at the top.
     */
    fuselage: SvgTexture;
    /** Tail fin, both faces. x = 0 is the leading (front) side, top is the fin tip. */
    tail: SvgTexture;
  };
}
