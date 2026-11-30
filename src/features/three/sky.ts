import { dhakaParts, type DateInput } from '@/lib/time';

/** Sky phases for the hero, chosen from Dhaka local time. */
export const skyPhases = ['dawn', 'noon', 'sunset', 'night'] as const;
export type SkyPhase = (typeof skyPhases)[number];

/**
 * Approximate year-round windows for Dhaka (sunrise ~05:15-06:40, sunset
 * ~17:10-18:50): dawn 05:00-06:59, noon 07:00-16:29, sunset 16:30-18:29,
 * night otherwise.
 */
export function skyPhaseAt(input: DateInput): SkyPhase {
  const { hour, minute } = dhakaParts(input);
  const m = hour * 60 + minute;
  if (m >= 5 * 60 && m < 7 * 60) return 'dawn';
  if (m >= 7 * 60 && m < 16 * 60 + 30) return 'noon';
  if (m >= 16 * 60 + 30 && m < 18 * 60 + 30) return 'sunset';
  return 'night';
}

export interface SkyPalette {
  zenith: string;
  horizon: string;
  /** Fog and distant haze. */
  haze: string;
  /** Sun (or moon at night) disc colour. */
  sun: string;
  /** Elevation of the sun/moon above the horizon, degrees. */
  sunElevation: number;
  /** Azimuth in degrees; 0 = straight ahead of the camera, positive = right. */
  sunAzimuth: number;
  /** Directional light intensity. */
  sunIntensity: number;
  /** Hemisphere (ambient) light intensity. */
  ambient: number;
  cloud: string;
  cloudShade: string;
  land: string;
  landAlt: string;
  river: string;
  sand: string;
  stars: boolean;
  /** Aircraft navigation lights are only worth drawing in the dark. */
  navLights: boolean;
}

export const skyPalettes: Record<SkyPhase, SkyPalette> = {
  dawn: {
    zenith: '#3b4f7a',
    horizon: '#f4b183',
    haze: '#e8b694',
    sun: '#ffd8a8',
    sunElevation: 6,
    sunAzimuth: -35,
    sunIntensity: 1.6,
    ambient: 0.7,
    cloud: '#f8e2d2',
    cloudShade: '#a990a2',
    land: '#5d7a4c',
    landAlt: '#7b8a4a',
    river: '#9fb6c4',
    sand: '#d9c2a0',
    stars: false,
    navLights: true,
  },
  noon: {
    zenith: '#3a78c4',
    horizon: '#c4e2f2',
    haze: '#d3e7f0',
    sun: '#fff7e3',
    sunElevation: 58,
    sunAzimuth: 25,
    sunIntensity: 2.4,
    ambient: 1,
    cloud: '#ffffff',
    cloudShade: '#bccbdb',
    land: '#6d9a48',
    landAlt: '#a3a84e',
    river: '#5b9cc2',
    sand: '#e6d6b0',
    stars: false,
    navLights: false,
  },
  sunset: {
    zenith: '#2b3466',
    horizon: '#f08c4d',
    haze: '#e39363',
    sun: '#ffa45c',
    sunElevation: 5,
    sunAzimuth: 40,
    sunIntensity: 1.7,
    ambient: 0.6,
    cloud: '#ffc8a0',
    cloudShade: '#82667a',
    land: '#55683a',
    landAlt: '#7c6f3a',
    river: '#d0936c',
    sand: '#d4a57c',
    stars: false,
    navLights: true,
  },
  night: {
    zenith: '#060c1d',
    horizon: '#1e2c4d',
    haze: '#17223d',
    sun: '#e6ebf7',
    sunElevation: 32,
    sunAzimuth: -30,
    sunIntensity: 0.45,
    ambient: 0.35,
    cloud: '#56617f',
    cloudShade: '#252d44',
    land: '#1b2a24',
    landAlt: '#223127',
    river: '#2e4a66',
    sand: '#3a4152',
    stars: true,
    navLights: true,
  },
};

export function skyPaletteAt(input: DateInput): SkyPalette {
  return skyPalettes[skyPhaseAt(input)];
}
