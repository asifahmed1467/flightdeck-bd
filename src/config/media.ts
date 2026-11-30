/**
 * Optional real photographs, supplied by the owner of this deployment.
 *
 * Empty on purpose: the app ships no photos, and the 3D and illustrated views are shown instead.
 * Add only pictures you hold a licence for, showing no airline name, logo or livery.
 * See public/media/README.md for sizes and an example entry.
 */
import type { AircraftTypeCode, CabinClass } from '@/contracts/common';

export interface Photo {
  /** A file under public/media (same origin, as the Content-Security-Policy requires). */
  src: `/media/${string}`;
  alt: { en: string; bn: string };
  width: number;
  height: number;
  /** Shown under the picture when the licence asks for it. */
  credit?: string;
}

export interface AircraftPhotos {
  plane?: Photo;
  seats?: Partial<Record<CabinClass, Photo>>;
}

export const AIRCRAFT_PHOTOS: Partial<Record<AircraftTypeCode, AircraftPhotos>> = {};
