'use client';

import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react';

import { StitchProgress } from '@/components/states/stitch-progress';
import { brand } from '@/config/brand';
import type { LiveryId } from '@/config/liveries';
import { QualityProvider, useQuality } from '@/features/three/quality-provider';
import { SceneErrorBoundary } from '@/features/three/scene-error-boundary';
import { skyPalettes, type SkyPhase } from '@/features/three/sky';
import { useI18n } from '@/i18n/i18n-provider';

import { HeroPoster } from './hero-poster';
import {
  canTilt,
  listenOrientation,
  listenPointer,
  requestTiltPermission,
  type ParallaxTarget,
} from './parallax-input';
import { useSkyPhase } from './use-sky-phase';

// three.js and the scene live in a separate chunk, requested only for 3D tiers.
const HeroScene = lazy(() => import('./scene/hero-scene'));

export interface HeroBackdropProps {
  /** Dhaka's sky phase at server render time, so the first paint matches. */
  initialPhase: SkyPhase;
  liveryId?: LiveryId;
}

/**
 * The cinematic hero as a full-screen backdrop. Place it first inside a
 * `relative isolate` container and put the form after it: the form never
 * waits for 3D. The 2.5D poster paints with the server HTML; the 3D scene
 * loads when the browser is idle and fades in over it. It renders one in-flow
 * row (loading line and tilt opt-in); the scenery itself is fixed behind.
 */
export function HeroBackdrop(props: HeroBackdropProps) {
  return (
    <QualityProvider>
      <Backdrop {...props} />
    </QualityProvider>
  );
}

/** True once the page has finished its first work, so 3D never delays the form. */
function useIdle(): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    const done = () => {
      setIdle(true);
    };
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(done, { timeout: 1500 });
      return () => {
        window.cancelIdleCallback(id);
      };
    }
    const timer = setTimeout(done, 300);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  return idle;
}

function Backdrop({ initialPhase, liveryId = brand.defaultLivery }: HeroBackdropProps) {
  const { ready, tier, settings, motion, reasons, fallBack, demote } = useQuality();
  const phase = useSkyPhase(initialPhase);
  const idle = useIdle();
  const [painted, setPainted] = useState(false);
  const poster = useRef<HTMLDivElement>(null);
  const parallax = useRef<ParallaxTarget>({ x: 0, y: 0 });
  const animate = ready && motion === 'full';
  const use3d = ready && idle && settings !== null;

  const move = useCallback(() => {
    poster.current?.style.setProperty('--px', parallax.current.x.toFixed(3));
    poster.current?.style.setProperty('--py', parallax.current.y.toFixed(3));
  }, []);

  useEffect(() => {
    if (!animate) return;
    return listenPointer(parallax.current, move);
  }, [animate, move]);

  const onReady = useCallback(() => {
    setPainted(true);
  }, []);
  const onContextLost = useCallback(() => {
    fallBack('context-lost');
  }, [fallBack]);
  const onCrash = useCallback(() => {
    fallBack('crash');
  }, [fallBack]);
  const onSlow = useCallback(() => {
    demote('slow');
  }, [demote]);

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10"
        data-testid="hero"
        data-tier={ready ? tier : 'pending'}
        data-quality-reasons={reasons.join(' ')}
        data-sky={phase}
        data-scene={use3d && painted ? '3d' : '2d'}
      >
        <div ref={poster} className="absolute inset-0">
          <HeroPoster phase={phase} liveryId={liveryId} />
        </div>
        {use3d ? (
          <div
            className={`absolute inset-0 transition-opacity duration-700 ${painted ? 'opacity-100' : 'opacity-0'}`}
          >
            <SceneErrorBoundary fallback={null} onError={onCrash}>
              <Suspense fallback={null}>
                <HeroScene
                  sky={skyPalettes[phase]}
                  liveryId={liveryId}
                  settings={settings}
                  animate={animate}
                  parallax={parallax}
                  onReady={onReady}
                  onContextLost={onContextLost}
                  onSlow={onSlow}
                />
              </Suspense>
            </SceneErrorBoundary>
          </div>
        ) : null}
      </div>
      <HeroControls loading={use3d && !painted} tiltAllowed={animate} target={parallax} onTilt={move} />
    </>
  );
}

type TiltState = 'off' | 'on' | 'denied';

const never = () => () => undefined;

/** The only parts of the hero that talk to the user: loading line and the tilt opt-in. */
function HeroControls({
  loading,
  tiltAllowed,
  target,
  onTilt,
}: {
  loading: boolean;
  tiltAllowed: boolean;
  target: RefObject<ParallaxTarget>;
  onTilt: () => void;
}) {
  const { t } = useI18n();
  const [tilt, setTilt] = useState<TiltState>('off');
  const supported = useSyncExternalStore(never, canTilt, () => false);

  useEffect(() => {
    if (tilt !== 'on' || !tiltAllowed) return;
    return listenOrientation(target.current, onTilt);
  }, [tilt, tiltAllowed, target, onTilt]);

  async function toggle() {
    if (tilt === 'on') {
      setTilt('off');
      return;
    }
    setTilt((await requestTiltPermission()) ? 'on' : 'denied');
  }

  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <div>
        {loading ? (
          <div className="rounded-control bg-surface-raised/90 px-3 py-2">
            <StitchProgress label={t.hero.loading} className="gap-1!" />
          </div>
        ) : null}
      </div>
      {supported && tiltAllowed ? (
        <button
          type="button"
          aria-pressed={tilt === 'on'}
          disabled={tilt === 'denied'}
          onClick={() => void toggle()}
          className="min-h-11 rounded-control border border-line bg-surface-raised/90 px-4 text-small font-semibold text-primary aria-pressed:bg-primary aria-pressed:text-on-primary disabled:text-ink-muted"
        >
          {tilt === 'denied' ? t.hero.tiltDenied : t.hero.tilt}
        </button>
      ) : null}
    </div>
  );
}
