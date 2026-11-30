'use client';

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

import { getCapabilities, getServerCapabilities, subscribeCapabilities } from './capability-store';
import {
  chooseTier,
  demoteTier,
  lowerTier,
  tierSettings,
  type DeviceCapabilities,
  type QualityTier,
  type TierSettings,
} from './quality';

export type DemoteReason = 'context-lost' | 'crash' | 'slow' | 'manual';

export interface QualityState {
  /** False during SSR and before the first client render: show the 2.5D poster. */
  ready: boolean;
  tier: QualityTier;
  /** Settings for 3D tiers; null when the tier is `fallback`. */
  settings: TierSettings | null;
  /**
   * `reduced` when the user prefers reduced motion, or the GPU is emulated on
   * the CPU (continuous frames would stall the forms): still frames, no parallax.
   */
  motion: 'full' | 'reduced';
  reasons: string[];
  capabilities: DeviceCapabilities | null;
  /** One tier down (e.g. sustained low frame rate). */
  demote: (reason: DemoteReason) => void;
  /** Straight to the 2.5D fallback (context lost, scene crash). */
  fallBack: (reason: DemoteReason) => void;
}

const QualityContext = createContext<QualityState | null>(null);

/**
 * Detects GPU/WebGL support, device memory, CPU cores, reduced motion,
 * Save-Data and low battery, and picks high / medium / low / fallback.
 * Runtime problems can only lower the tier, never raise it.
 */
export function QualityProvider({ children }: { children: ReactNode }) {
  const capabilities = useSyncExternalStore(subscribeCapabilities, getCapabilities, getServerCapabilities);
  const [cap, setCap] = useState<{ tier: QualityTier; reasons: string[] }>({ tier: 'high', reasons: [] });

  const demote = useCallback((reason: DemoteReason) => {
    setCap((prev) => ({ tier: demoteTier(prev.tier), reasons: [...prev.reasons, reason] }));
  }, []);
  const fallBack = useCallback((reason: DemoteReason) => {
    setCap((prev) => ({ tier: 'fallback', reasons: [...prev.reasons, reason] }));
  }, []);

  const value = useMemo<QualityState>(() => {
    if (!capabilities) {
      return {
        ready: false,
        tier: 'fallback',
        settings: null,
        motion: 'reduced',
        reasons: [],
        capabilities: null,
        demote,
        fallBack,
      };
    }
    const decision = chooseTier(capabilities);
    const tier = lowerTier(decision.tier, cap.tier);
    return {
      ready: true,
      tier,
      settings: tier === 'fallback' ? null : tierSettings[tier],
      motion: capabilities.reducedMotion || capabilities.softwareRenderer ? 'reduced' : 'full',
      reasons: [...decision.reasons, ...cap.reasons],
      capabilities,
      demote,
      fallBack,
    };
  }, [capabilities, cap, demote, fallBack]);

  return <QualityContext value={value}>{children}</QualityContext>;
}

export function useOptionalQuality(): QualityState | null {
  return use(QualityContext);
}

export function useQuality(): QualityState {
  const value = use(QualityContext);
  if (!value) throw new Error('useQuality must be used inside <QualityProvider>');
  return value;
}
