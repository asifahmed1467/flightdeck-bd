/** Pure quality-tier logic shared by every 3D feature. No browser APIs here. */

export const tiers = ['high', 'medium', 'low', 'fallback'] as const;
export type QualityTier = (typeof tiers)[number];

export interface DeviceCapabilities {
  /** Highest WebGL version a context could be created for (0 = none). */
  webgl: 0 | 1 | 2;
  /** SwiftShader, llvmpipe and similar CPU renderers. */
  softwareRenderer: boolean;
  /** navigator.deviceMemory in GB; null when the browser does not tell (Safari, Firefox). */
  deviceMemoryGb: number | null;
  /** navigator.hardwareConcurrency; null when unknown. */
  cpuCores: number | null;
  /** MAX_TEXTURE_SIZE; null when unknown. */
  maxTextureSize: number | null;
  reducedMotion: boolean;
  /** Save-Data header / Data Saver mode. */
  saveData: boolean;
  /** Battery low and not charging (the closest web signal to battery saver). */
  batterySaver: boolean;
}

export interface TierDecision {
  tier: QualityTier;
  /** Why the tier was capped, for diagnostics (data-quality-reasons). */
  reasons: string[];
}

const rank: Record<QualityTier, number> = { high: 0, medium: 1, low: 2, fallback: 3 };

/** The lower of two tiers. */
export function lowerTier(a: QualityTier, b: QualityTier): QualityTier {
  return rank[a] >= rank[b] ? a : b;
}

/** One step down: high -> medium -> low -> fallback. */
export function demoteTier(tier: QualityTier): QualityTier {
  return tiers[Math.min(rank[tier] + 1, tiers.length - 1)] ?? 'fallback';
}

export function chooseTier(c: DeviceCapabilities): TierDecision {
  let tier: QualityTier = 'high';
  const reasons: string[] = [];
  const cap = (limit: QualityTier, reason: string) => {
    if (rank[limit] > rank[tier]) tier = limit;
    if (rank[limit] > 0) reasons.push(reason);
  };

  if (c.webgl === 0) cap('fallback', 'no-webgl');
  if (c.saveData) cap('fallback', 'save-data');
  if (c.reducedMotion) cap('low', 'reduced-motion');
  if (c.batterySaver) cap('low', 'battery-saver');
  if (c.softwareRenderer) cap('low', 'software-renderer');
  if (c.deviceMemoryGb !== null && c.deviceMemoryGb <= 2) cap('low', 'memory<=2gb');
  else if (c.deviceMemoryGb !== null && c.deviceMemoryGb <= 4) cap('medium', 'memory<=4gb');
  if (c.cpuCores !== null && c.cpuCores <= 2) cap('low', 'cores<=2');
  else if (c.cpuCores !== null && c.cpuCores <= 4) cap('medium', 'cores<=4');
  if (c.webgl === 1) cap('medium', 'webgl1');
  if (c.maxTextureSize !== null && c.maxTextureSize < 4096) cap('medium', 'small-textures');

  return { tier, reasons };
}

export interface TierSettings {
  /** Device-pixel-ratio range for adaptive DPR. */
  dpr: { min: number; max: number };
  antialias: boolean;
  /** Number of cloud clusters in the hero. */
  clouds: number;
  /** Puffs per cloud cluster. */
  puffs: number;
  /** Radial segments for round parts of procedural models. */
  segments: number;
  /** Extra procedural detail in shaders (field patchwork, sand banks). */
  detail: boolean;
}

export const tierSettings: Record<Exclude<QualityTier, 'fallback'>, TierSettings> = {
  high: { dpr: { min: 1, max: 2 }, antialias: true, clouds: 34, puffs: 6, segments: 32, detail: true },
  medium: { dpr: { min: 0.75, max: 1.5 }, antialias: true, clouds: 22, puffs: 5, segments: 20, detail: true },
  low: { dpr: { min: 0.6, max: 1 }, antialias: false, clouds: 12, puffs: 4, segments: 12, detail: false },
};

export const DPR_STEP = 0.25;

/**
 * Adaptive DPR: step the pixel ratio down when the measured frame rate drops
 * and back up when there is headroom. Hysteresis avoids flip-flopping.
 */
export function nextDpr(current: number, fps: number, range: { min: number; max: number }): number {
  if (fps < 45 && current > range.min) return Math.max(range.min, round(current - DPR_STEP));
  if (fps > 58 && current < range.max) return Math.min(range.max, round(current + DPR_STEP));
  return current;
}

/** At minimum DPR and still this slow: give up on this tier. */
export const DEMOTE_FPS = 20;

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
