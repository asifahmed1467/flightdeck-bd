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
  /** Deep aviation navy: primary actions, active navigation. */
  primary: Hex;
  /** Darker primary for hover/pressed states and dense text on light surfaces. */
  primaryStrong: Hex;
  /** Text and icons placed on `primary`. */
  onPrimary: Hex;
  /** Burnt-orange accent: key calls to action, focus rings, important badges. */
  accent: Hex;
  /** Text and icons placed on `accent`. */
  onAccent: Hex;
  /** Light cool-grey page background. */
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
  /** Gold kantha thread: decorative stitches only, never text. */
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
    primary: '#0b4a8f',
    primaryStrong: '#072f5f',
    onPrimary: '#ffffff',
    accent: '#c2410c',
    onAccent: '#ffffff',
    surface: '#f3f6fa',
    surfaceRaised: '#ffffff',
    surfaceSunken: '#e7edf5',
    ink: '#0b1730',
    inkMuted: '#4a5670',
    line: '#d5dde8',
    thread: '#e0a526',
    success: '#147a3e',
    warning: '#8a4b08',
    danger: '#b91c1c',
  },
  defaultLivery: 'nokshi-river',
  pattern: { stitch: 7, gap: 5, weight: 2 },
  radius: { control: 12, card: 20 },
} as const satisfies Brand;

export type BrandLocaleKey = keyof Brand['name'];
