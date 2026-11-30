/** Browser capability detection for quality tiers. Client only. */

import type { DeviceCapabilities } from './quality';

interface NavigatorExtras {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
  getBattery?: () => Promise<{ charging: boolean; level: number }>;
}

const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render|mesa offscreen/i;

function probeWebgl(): Pick<DeviceCapabilities, 'webgl' | 'softwareRenderer' | 'maxTextureSize'> {
  try {
    const canvas = document.createElement('canvas');
    const gl2 = canvas.getContext('webgl2');
    const gl = gl2 ?? canvas.getContext('webgl');
    if (!gl) return { webgl: 0, softwareRenderer: false, maxTextureSize: null };
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return {
      webgl: gl2 ? 2 : 1,
      softwareRenderer: SOFTWARE_RENDERER.test(renderer),
      maxTextureSize: Number.isFinite(maxTextureSize) ? maxTextureSize : null,
    };
  } catch {
    return { webgl: 0, softwareRenderer: false, maxTextureSize: null };
  }
}

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/** Synchronous part of detection (everything except the battery). */
export function detectCapabilities(): DeviceCapabilities {
  const nav = navigator as Navigator & NavigatorExtras;
  return {
    ...probeWebgl(),
    deviceMemoryGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
    cpuCores:
      typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0
        ? nav.hardwareConcurrency
        : null,
    reducedMotion: window.matchMedia(REDUCED_MOTION_QUERY).matches,
    saveData: nav.connection?.saveData === true,
    batterySaver: false,
  };
}

/** Battery low and not charging. Resolves false where the API is missing (Safari, Firefox). */
export async function detectBatterySaver(): Promise<boolean> {
  const nav = navigator as Navigator & NavigatorExtras;
  if (!nav.getBattery) return false;
  try {
    const battery = await nav.getBattery();
    return !battery.charging && battery.level <= 0.2;
  } catch {
    return false;
  }
}
