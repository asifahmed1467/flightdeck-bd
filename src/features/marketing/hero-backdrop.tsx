'use client';

import { lazy, Suspense, useCallback, useState } from 'react';

import { QualityProvider, useQuality } from '@/features/three/quality-provider';
import { SceneErrorBoundary } from '@/features/three/scene-error-boundary';

// three.js loads after the page, and only on devices that can draw it.
const HeroScene = lazy(() => import('./hero-scene'));

/** The picture behind the hero: a painted sunset sky, then the 3D flight over it. */
export function HeroBackdrop() {
  return (
    <QualityProvider>
      <Backdrop />
    </QualityProvider>
  );
}

function Backdrop() {
  const { settings, motion, fallBack, demote } = useQuality();
  const [painted, setPainted] = useState(false);
  const onReady = useCallback(() => {
    setPainted(true);
  }, []);
  const onContextLost = useCallback(() => {
    fallBack('context-lost');
  }, [fallBack]);
  const onSlow = useCallback(() => {
    demote('slow');
  }, [demote]);

  return (
    <div aria-hidden="true" className="hero-sky absolute inset-0">
      {settings ? (
        <div
          data-testid="hero-3d"
          data-ready={painted}
          className={`absolute inset-0 transition-opacity duration-1000 ${painted ? 'opacity-100' : 'opacity-0'}`}
        >
          <SceneErrorBoundary
            fallback={null}
            onError={() => {
              fallBack('crash');
            }}
          >
            <Suspense fallback={null}>
              <HeroScene
                settings={settings}
                still={motion === 'reduced'}
                onReady={onReady}
                onContextLost={onContextLost}
                onSlow={onSlow}
              />
            </Suspense>
          </SceneErrorBoundary>
        </div>
      ) : null}
      <div className="hero-scrim absolute inset-0" />
    </div>
  );
}
