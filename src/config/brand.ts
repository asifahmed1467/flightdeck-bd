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
  /** Bright sky blue on the navy theme: primary actions, links, active navigation. */
  primary: Hex;
  /** Stronger (lighter) primary for hover states and headings on the dark surfaces. */
  primaryStrong: Hex;
  /** Text and icons placed on `primary`. */
  onPrimary: Hex;
  /** Sunrise-orange accent: key calls to action, focus rings, important badges. */
  accent: Hex;
  /** Text and icons placed on `accent`. */
  onAccent: Hex;
  /** Deep midnight-navy page background (the site uses a dark theme). */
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
  /**
   * Inside the 3D aircraft. Kept separate from the site's colours: cabins are light even
   * when the website uses a dark theme.
   */
  cabin: { wall: Hex; panel: Hex; floor: Hex; trim: Hex; fabric: Hex };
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
    primary: '#5fb0ff',
    primaryStrong: '#9dcdff',
    onPrimary: '#06142b',
    accent: '#ff8a3d',
    onAccent: '#1a0b00',
    surface: '#0a1a33',
    surfaceRaised: '#11284d',
    surfaceSunken: '#071328',
    ink: '#eef3fb',
    inkMuted: '#a8b6cf',
    line: '#29466f',
    thread: '#f2b84b',
    success: '#4ade80',
    warning: '#fbbf24',
    danger: '#ff8080',
  },
  cabin: { wall: '#eef3fa', panel: '#ffffff', floor: '#c4d2e6', trim: '#b4c4da', fabric: '#3a4866' },
  defaultLivery: 'nokshi-river',
  pattern: { stitch: 7, gap: 5, weight: 2 },
  radius: { control: 12, card: 20 },
} as const satisfies Brand;

export type BrandLocaleKey = keyof Brand['name'];
