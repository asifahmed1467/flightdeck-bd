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
/** Orbit angle of the opening view: from behind the left wing. */
const DEFAULT_YAW = -0.7;
const chip =
  'min-h-9 min-w-9 rounded-full px-3 text-small font-semibold text-primary aria-pressed:bg-primary aria-pressed:text-on-primary disabled:opacity-40';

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
  // Start on the whole aircraft, seen from a three-quarter angle.
  const [camera, setCamera] = useState({ zoom: 0, yaw: DEFAULT_YAW });
  const view = useRef(camera);
  const zoomBy = (step: number) => {
    setCamera((c) => ({ ...c, zoom: clamp(c.zoom + step) }));
  };
  /** Moving along the cabin only makes sense up close. */
  const moveTo = (next: number | ((p: number) => number)) => {
    setPosition(next);
    setCamera((c) => (c.zoom < 0.5 ? { ...c, zoom: 0.7 } : c));
  };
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
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<number | null>(null);

  useEffect(() => {
    focus.current = position;
  }, [position]);
  useEffect(() => {
    view.current = camera;
  }, [camera]);

  useEffect(() => {
    const node = box.current;
    if (!node) return;
    // Non-passive: the wheel zooms the aircraft instead of scrolling the page.
    const wheel = (event: WheelEvent) => {
      // Fully in or fully out, the page scrolls as usual.
      const atEnd = event.deltaY < 0 ? view.current.zoom >= 1 : view.current.zoom <= 0;
      if (atEnd) return;
      event.preventDefault();
      setCamera((c) => ({ ...c, zoom: clamp(c.zoom - event.deltaY / 900) }));
    };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => {
      node.removeEventListener('wheel', wheel);
    };
  }, [takingOff]);

  function drag(event: PointerEvent) {
    const last = pointers.current.get(event.pointerId);
    if (!last) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size >= 2) {
      // Two fingers: pinch to zoom.
      const [a, b] = [...pointers.current.values()];
      if (!a || !b) return;
      const spread = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.current !== null) {
        const change = (spread - pinch.current) / 400;
        setCamera((c) => ({ ...c, zoom: clamp(c.zoom + change) }));
      }
      pinch.current = spread;
      return;
    }
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    // Sideways orbits around the aircraft; up and down walks along the cabin.
    if (Math.abs(dx) > Math.abs(dy)) {
      setCamera((c) => ({ ...c, yaw: c.yaw - dx / 220 }));
    } else if (dy !== 0) {
      moveTo((p) => clamp(p - dy / 700));
    }
  }
  const release = (event: PointerEvent) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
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
          pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        }}
        onPointerMove={drag}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={release}
        className="sky-stage relative h-[64dvh] min-h-96 touch-none overflow-hidden rounded-card border border-line select-none"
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
                view={view}
                focusKey={position + camera.zoom * 10 + camera.yaw * 100}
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
        <div
          role="group"
          aria-label={copy.camera}
          className="absolute top-3 right-3 flex gap-1 rounded-full bg-surface-raised/85 p-1 shadow-lg backdrop-blur"
        >
          <button
            type="button"
            className={chip}
            aria-pressed={camera.zoom === 0}
            onClick={() => {
              setCamera({ zoom: 0, yaw: DEFAULT_YAW });
            }}
          >
            {copy.overview}
          </button>
          <button
            type="button"
            className={chip}
            aria-label={copy.zoomOut}
            disabled={camera.zoom <= 0}
            onClick={() => {
              zoomBy(-0.25);
            }}
          >
            −
          </button>
          <button
            type="button"
            className={chip}
            aria-label={copy.zoomIn}
            disabled={camera.zoom >= 1}
            onClick={() => {
              zoomBy(0.25);
            }}
          >
            +
          </button>
        </div>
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
            moveTo(Number(event.target.value) / 100);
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
