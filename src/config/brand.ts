/**
 * The single source of all branding (white-label).
 *
 * To rebrand the product for a carrier, replace this object (and later the
 * livery texture in /public/brand). Design tokens, CSS variables, the theme
 * colour and nokshi stitch patterns are all derived from it, so no component
 * hard-codes a colour or a brand name.
 *
 * Default demo brand: "Nokshi Air", an original brand named after nokshi
 * kantha, the embroidered quilt of Bengal. It is not affiliated with any
 * real airline and uses no real airline's name, logo or livery.
 */

import type { LiveryId } from './liveries/types';

export type Hex = `#${string}`;

export interface BrandColors {
  /** Deep delta green: primary actions, active navigation. */
  primary: Hex;
  /** Darker primary for hover/pressed states and dense text on light surfaces. */
  primaryStrong: Hex;
  /** Text and icons placed on `primary`. */
  onPrimary: Hex;
  /** Sun red accent: highlights, focus rings, important badges. */
  accent: Hex;
  /** Text and icons placed on `accent`. */
  onAccent: Hex;
  /** Warm white page background. */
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
  name: { en: 'Nokshi Air', bn: 'নকশি এয়ার' },
  code: 'NK',
  colors: {
    primary: '#0b5a43',
    primaryStrong: '#073d2e',
    onPrimary: '#fbf6ec',
    accent: '#c42b32',
    onAccent: '#fffdf8',
    surface: '#fbf6ec',
    surfaceRaised: '#fffdf8',
    surfaceSunken: '#f1e9da',
    ink: '#1a2420',
    inkMuted: '#4a5751',
    line: '#ddd1bc',
    thread: '#d99a1e',
    success: '#1d6b45',
    warning: '#7d5200',
    danger: '#b3261e',
  },
  defaultLivery: 'nokshi-lotus',
  pattern: { stitch: 7, gap: 5, weight: 2 },
  radius: { control: 12, card: 20 },
} as const satisfies Brand;

export type BrandLocaleKey = keyof Brand['name'];
