'use client';

import { lazy, Suspense, useCallback, useEffect, useState } from 'react';

import { StitchProgress } from '@/components/states/stitch-progress';
import { buttonClass } from '@/components/ui/button-styles';
import type { LiveryId } from '@/config/liveries';
import type { AircraftType } from '@/contracts/flight';
import { useQuality } from '@/features/three/quality-provider';
import { SceneErrorBoundary } from '@/features/three/scene-error-boundary';
import { skyPalettes, skyPhaseAt } from '@/features/three/sky';
import { useI18n } from '@/i18n/i18n-provider';

const TakeoffScene = lazy(() => import('./takeoff-scene'));

/** If frames stall (background tab, very slow device), move on to the cabin anyway. */
const GIVE_UP_MS = 12_000;
/** The cloud closes over the picture just before the cabin appears. */
const CLOUD_AFTER_MS = 5200;

/** The take-off that opens the 3D cabin. Always skippable. */
export function TakeoffIntro({
  aircraftType,
  liveryId,
  depAt,
  onDone,
  onSkip,
}: {
  aircraftType: AircraftType;
  liveryId: LiveryId;
  depAt: string;
  onDone: () => void;
  onSkip: () => void;
}) {
  const { t } = useI18n();
  const { settings, fallBack } = useQuality();
  const [painted, setPainted] = useState(false);
  const [clouding, setClouding] = useState(false);
  const onReady = useCallback(() => {
    setPainted(true);
  }, []);
  const onContextLost = useCallback(() => {
    fallBack('context-lost');
  }, [fallBack]);

  useEffect(() => {
    const timer = setTimeout(onDone, GIVE_UP_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [onDone]);
  useEffect(() => {
    if (!painted) return;
    const timer = setTimeout(() => {
      setClouding(true);
    }, CLOUD_AFTER_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [painted]);

  if (!settings) return null;

  return (
    <div
      data-testid="takeoff-intro"
      className="relative h-[60dvh] min-h-80 overflow-hidden rounded-card border border-line bg-surface-sunken"
    >
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${painted ? 'opacity-100' : 'opacity-0'}`}
      >
        <SceneErrorBoundary fallback={null} onError={onDone}>
          <Suspense fallback={null}>
            <TakeoffScene
              aircraftType={aircraftType}
              liveryId={liveryId}
              palette={skyPalettes[skyPhaseAt(depAt)]}
              settings={settings}
              onReady={onReady}
              onDone={onDone}
              onContextLost={onContextLost}
            />
          </Suspense>
        </SceneErrorBoundary>
      </div>
      {painted ? null : (
        <div className="absolute inset-0 flex items-center justify-center">
          <StitchProgress label={t.seats.intro.loading} />
        </div>
      )}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 bg-surface transition-opacity duration-1000 ${clouding ? 'opacity-100' : 'opacity-0'}`}
      />
      <button
        type="button"
        onClick={onSkip}
        className={`${buttonClass('secondary')} absolute right-3 bottom-3`}
      >
        {t.seats.intro.skip}
      </button>
    </div>
  );
}
