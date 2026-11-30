/**
 * The single source of all branding (white-label).
 *
 * To rebrand the product for a carrier, replace this object (and later the
 * livery texture in /public/brand). Design tokens, CSS variables, the theme
 * colour and nokshi stitch patterns are all derived from it, so no component
 * hard-codes a colour or a brand name.
 *
 * Current brand: "ASIF AIR", with patterns inspired by nokshi kantha, the
 * embroidered quilt of Bengal. It is not affiliated with any
 * real airline and uses no real airline's name, logo or livery.
 */

import type { LiveryId } from './liveries/types';

export type Hex = `#${string}`;

export interface BrandColors {
  /** Deep sky blue: primary actions, active navigation. */
  primary: Hex;
  /** Darker primary for hover/pressed states and dense text on light surfaces. */
  primaryStrong: Hex;
  /** Text and icons placed on `primary`. */
  onPrimary: Hex;
  /** Sunset magenta accent: highlights, focus rings, important badges. */
  accent: Hex;
  /** Text and icons placed on `accent`. */
  onAccent: Hex;
  /** Cool white page background. */
  surface: Hex;
  /** Cards and bars that sit on the page background. */
  surfaceRaised: Hex;
  /** Recessed areas (skeletons, wells). */
  surfaceSunken: Hex;
  /** Main text colour. */
  ink: Hex;
  /** Secondary text colour (still AA on every surface). */
  inkMuted: Hex;
  /** Hairlines and dividers (decorative, not used for text). */
  line: Hex;
  /** Marigold kantha thread: decorative stitches only, never text. */
  thread: Hex;
  success: Hex;
  warning: Hex;
  danger: Hex;
}

export interface StitchPattern {
  /** Length of one visible running stitch, in CSS px. */
  stitch: number;
  /** Gap between stitches, in CSS px. */
  gap: number;
  /** Thread thickness, in CSS px. */
  weight: number;
}

export interface Brand {
  id: string;
  /** Brand name per locale; also used in page titles. */
  name: { en: string; bn: string };
  /** Short code shown in compact spaces (e.g. the boarding pass). */
  code: string;
  colors: BrandColors;
  /** Default aircraft livery (see src/config/liveries). */
  defaultLivery: LiveryId;
  pattern: StitchPattern;
  /** Corner radius scale in CSS px. */
  radius: { control: number; card: number };
}

export const brand = {
  id: 'nokshi-air',
  name: { en: 'ASIF AIR', bn: 'আসিফ এয়ার' },
  code: 'ASF',
  colors: {
    primary: '#1d3fa8',
    primaryStrong: '#142a72',
    onPrimary: '#ffffff',
    accent: '#c2255c',
    onAccent: '#ffffff',
    surface: '#f4f6ff',
    surfaceRaised: '#ffffff',
    surfaceSunken: '#e7ecfd',
    ink: '#101936',
    inkMuted: '#465274',
    line: '#d5dcf5',
    thread: '#f08c00',
    success: '#146c43',
    warning: '#7a4d00',
    danger: '#b42318',
  },
  defaultLivery: 'nokshi-river',
  pattern: { stitch: 7, gap: 5, weight: 2 },
  radius: { control: 12, card: 20 },
} as const satisfies Brand;

export type BrandLocaleKey = keyof Brand['name'];
