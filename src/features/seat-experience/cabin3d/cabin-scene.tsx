'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { PerspectiveCamera, Vector3 } from 'three';

import { getLivery, type LiveryId } from '@/config/liveries';
import type { AircraftType } from '@/contracts/flight';
import type { Seat } from '@/contracts/seat-map';
import { AdaptiveDpr } from '@/features/three/adaptive-dpr';
import { damp } from '@/features/three/parallax';
import type { TierSettings } from '@/features/three/quality';

import { Airframe } from './airframe';
import { cabinGeometry, easeInOut, INTRO, unit, type CabinGeometry } from './cabin-geometry';
import { Seats3D, type Clock } from './seats-3d';

export interface CabinSceneProps {
  aircraftType: AircraftType;
  liveryId: LiveryId;
  seats: readonly Seat[];
  selected: readonly string[];
  settings: TierSettings;
  /** Reduced motion: no fly-in or cutaway sweep; the cabin fades in. */
  still: boolean;
  /** Play the fly-in (false when returning to the 3D view). */
  intro: boolean;
  /** Where along the cabin to look: 0 = front, 1 = rear. */
  focus: RefObject<number>;
  /** Changes whenever `focus` does, so a still scene redraws. */
  focusKey: number;
  onPick: (seat: Seat) => void;
  onReady: () => void;
  onContextLost: () => void;
  onSlow: () => void;
}

const FOV = 42;
const LOOK = new Vector3(0, 0.85, 0.52).normalize();

export default function CabinScene(props: CabinSceneProps) {
  const { settings, still } = props;
  const maxDpr = Math.max(settings.dpr.min, Math.min(window.devicePixelRatio, settings.dpr.max));
  return (
    <Canvas
      aria-hidden="true"
      frameloop={still ? 'demand' : 'always'}
      dpr={maxDpr}
      camera={{ position: [0, 8, 6], fov: FOV, near: 0.3, far: 200 }}
      gl={{ antialias: settings.antialias, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.localClippingEnabled = true;
      }}
    >
      {still ? null : <AdaptiveDpr min={settings.dpr.min} max={maxDpr} onSlow={props.onSlow} />}
      <World {...props} />
    </Canvas>
  );
}

function World(props: CabinSceneProps) {
  const { aircraftType, still, intro } = props;
  const geometry = useMemo(() => cabinGeometry(aircraftType.layout), [aircraftType]);
  // A skipped intro starts the clock past every animation.
  const clock = useRef(intro || still ? 0 : INTRO.end);

  useEffect(
    () => () => {
      document.body.style.cursor = '';
    },
    [],
  );

  return (
    <>
      {/* First, so the others read this frame's time. */}
      <Director {...props} geometry={geometry} clock={clock} />
      <hemisphereLight args={['#ffffff', '#8a7f6a', 1.8]} />
      <directionalLight position={[6, 12, 4]} intensity={1.4} />
      <Airframe
        type={aircraftType}
        geometry={geometry}
        livery={getLivery(props.liveryId)}
        segments={props.settings.segments}
        clock={clock}
        still={still}
        cutaway={intro && !still}
      />
      <Seats3D
        seats={props.seats}
        selected={props.selected}
        geometry={geometry}
        clock={clock}
        still={still}
        onPick={props.onPick}
      />
    </>
  );
}

/** Runs the clock and the camera, and reports the first frames and a lost context. */
function Director({
  geometry,
  clock,
  still,
  focus,
  focusKey,
  onReady,
  onContextLost,
}: CabinSceneProps & { geometry: CabinGeometry; clock: Clock & { current: number } }) {
  const canvas = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const frames = useRef(0);
  const z = useRef<number | null>(null);
  const eye = useMemo(() => new Vector3(), []);
  const target = useMemo(() => new Vector3(), []);

  useEffect(() => {
    const lost = (event: Event) => {
      event.preventDefault();
      onContextLost();
    };
    canvas.addEventListener('webglcontextlost', lost);
    return () => {
      canvas.removeEventListener('webglcontextlost', lost);
    };
  }, [canvas, onContextLost]);

  useEffect(() => {
    invalidate();
  }, [focusKey, invalidate]);

  useFrame(({ camera, size }, delta) => {
    const dt = Math.min(delta, 0.05);
    clock.current += dt;
    if (frames.current <= 2) {
      frames.current += 1;
      if (frames.current > 2) onReady();
      else invalidate();
    }

    const { front, rear, halfWidth } = geometry;
    const aspect = size.width / Math.max(1, size.height);
    const lens = camera instanceof PerspectiveCamera ? camera.fov : FOV;
    // Far enough to see both windows, whatever the screen shape.
    const fit = (halfWidth + 0.7) / (Math.tan((lens * Math.PI) / 360) * aspect);
    const distance = Math.min(18, Math.max(6, fit));
    const wanted = front + 2 + focus.current * Math.max(0, rear - front - 4);
    z.current = still || z.current === null ? wanted : damp(z.current, wanted, 6, dt);

    target.set(0, 0, z.current);
    eye.copy(LOOK).multiplyScalar(distance).add(target);
    const t = still ? 1 : unit(clock.current / INTRO.flight);
    if (t < 1) {
      // The one hero move: from outside, off the nose, down into the cabin.
      const k = easeInOut(t);
      const outside = new Vector3(11, 5, front - 9);
      camera.position.lerpVectors(outside, eye, k);
      camera.position.y += Math.sin(k * Math.PI) * 3;
      target.lerpVectors(new Vector3(0, 0, front + 3), target.clone(), k);
    } else {
      camera.position.copy(eye);
    }
    camera.lookAt(target);
  });

  return null;
}
