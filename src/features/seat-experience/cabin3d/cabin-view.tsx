'use client';

import { lazy, Suspense, useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';

import { StitchProgress } from '@/components/states/stitch-progress';
import { useQuality } from '@/features/three/quality-provider';
import { SceneErrorBoundary } from '@/features/three/scene-error-boundary';
import { useI18n } from '@/i18n/i18n-provider';

import { SeatLegend } from '../seat-legend';
import { introSeen, markIntroSeen } from '../takeoff/intro-memory';
import { TakeoffIntro } from '../takeoff/takeoff-intro';
import type { CabinSceneProps } from './cabin-scene';

// three.js and the cabin live in their own chunk, requested only for 3D tiers.
const CabinScene = lazy(() => import('./cabin-scene'));

type Props = Pick<CabinSceneProps, 'aircraftType' | 'liveryId' | 'seats' | 'selected' | 'onPick'> & {
  /** Bring this row into view when it changes. */
  focusRow: number | null;
  /** Whether the fly-in has already been shown on this page. */
  introPlayed: boolean;
  onIntroPlayed: () => void;
  /** Set when choosing seats on a flight: adds the take-off, once per session. */
  flightId?: string;
  /** Departure time, for the take-off sky. */
  depAt?: string | undefined;
};

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** The 3D cabin with its scroll controls. The 2D grid is its accessible equal. */
export function CabinView({ focusRow, introPlayed, onIntroPlayed, flightId, depAt, ...scene }: Props) {
  const { t } = useI18n();
  const copy = t.seats.cabin;
  const { settings, motion, fallBack, demote } = useQuality();
  const rows = Math.max(1, scene.aircraftType.layout.rows.length - 1);
  const along = (row: number) => clamp((row - 1) / rows);
  const [position, setPosition] = useState(() => (focusRow === null ? 0.15 : along(focusRow)));
  const [seenRow, setSeenRow] = useState(focusRow);
  if (focusRow !== seenRow) {
    setSeenRow(focusRow);
    if (focusRow !== null) setPosition(along(focusRow));
  }
  const focus = useRef(position);
  const [painted, setPainted] = useState(false);
  // Decided once per mount, so the intro is not cut short when it is recorded.
  const [intro, setIntro] = useState(() => !introPlayed && !(flightId && introSeen(flightId)));
  const [takingOff, setTakingOff] = useState(() => Boolean(flightId) && intro && motion === 'full');
  const [takeoffAt] = useState(() => depAt ?? new Date().toISOString());
  useEffect(() => {
    if (intro && flightId) markIntroSeen(flightId);
  }, [intro, flightId]);
  const land = useCallback(() => {
    setTakingOff(false);
  }, []);
  const skip = useCallback(() => {
    // Straight to the seats: no take-off and no fly-in.
    setIntro(false);
    setTakingOff(false);
  }, []);
  const box = useRef<HTMLDivElement>(null);
  const lastY = useRef<number | null>(null);

  useEffect(() => {
    focus.current = position;
  }, [position]);

  useEffect(() => {
    const node = box.current;
    if (!node) return;
    // Non-passive: the wheel moves along the cabin instead of the page.
    const wheel = (event: WheelEvent) => {
      // At either end the page scrolls as usual.
      const atEnd = event.deltaY < 0 ? focus.current <= 0 : focus.current >= 1;
      if (atEnd) return;
      event.preventDefault();
      setPosition((p) => clamp(p + event.deltaY / 2000));
    };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => {
      node.removeEventListener('wheel', wheel);
    };
  }, [takingOff]);

  function drag(event: PointerEvent) {
    if (lastY.current === null) return;
    const dy = event.clientY - lastY.current;
    lastY.current = event.clientY;
    // The cabin follows the finger.
    setPosition((p) => clamp(p - dy / 700));
  }
  const release = () => {
    lastY.current = null;
  };

  const onReady = useCallback(() => {
    setPainted(true);
    onIntroPlayed();
  }, [onIntroPlayed]);
  const onContextLost = useCallback(() => {
    fallBack('context-lost');
  }, [fallBack]);
  const onSlow = useCallback(() => {
    demote('slow');
  }, [demote]);

  if (!settings) return null;
  if (takingOff) {
    return (
      <TakeoffIntro
        aircraftType={scene.aircraftType}
        liveryId={scene.liveryId}
        depAt={takeoffAt}
        onDone={land}
        onSkip={skip}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={box}
        data-testid="cabin-3d"
        data-ready={painted}
        onPointerDown={(event) => {
          lastY.current = event.clientY;
        }}
        onPointerMove={drag}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={release}
        className="relative h-[60dvh] min-h-80 touch-none overflow-hidden rounded-card border border-line bg-linear-to-b from-surface-sunken to-surface select-none"
      >
        <div
          className={`absolute inset-0 transition-opacity duration-500 ${painted ? 'opacity-100' : 'opacity-0'}`}
        >
          <SceneErrorBoundary
            fallback={null}
            onError={() => {
              fallBack('crash');
            }}
          >
            <Suspense fallback={null}>
              <CabinScene
                {...scene}
                settings={settings}
                still={motion === 'reduced'}
                intro={intro}
                focus={focus}
                focusKey={position}
                onReady={onReady}
                onContextLost={onContextLost}
                onSlow={onSlow}
              />
            </Suspense>
          </SceneErrorBoundary>
        </div>
        {painted ? null : (
          <div className="absolute inset-0 flex items-center justify-center">
            <StitchProgress label={copy.loading} />
          </div>
        )}
      </div>
      <label className="flex min-h-11 items-center gap-3 text-small">
        <span>{copy.front}</span>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(position * 100)}
          aria-label={copy.position}
          onChange={(event) => {
            setPosition(Number(event.target.value) / 100);
          }}
          className="min-h-11 flex-1"
        />
        <span>{copy.rear}</span>
      </label>
      <p className="text-small text-ink-muted">{copy.help}</p>
      <SeatLegend classCodes={[...new Set(scene.aircraftType.layout.rows.map((r) => r.classCode))]} />
    </div>
  );
}
