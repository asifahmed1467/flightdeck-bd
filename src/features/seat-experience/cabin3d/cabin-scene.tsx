'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { PerspectiveCamera, Vector3 } from 'three';

import { getLivery, type LiveryId } from '@/config/liveries';
import type { AircraftType } from '@/contracts/flight';
import type { Seat } from '@/contracts/seat-map';
import { AdaptiveDpr } from '@/features/three/adaptive-dpr';
import { damp } from '@/features/three/parallax';
import { Cloudscape, SKY_RADIUS } from '@/features/three/cloudscape';
import type { TierSettings } from '@/features/three/quality';
import type { SkyPalette } from '@/features/three/sky';

import { Airframe } from './airframe';
import {
  airframeExtent,
  cabinGeometry,
  easeInOut,
  INTRO,
  lerp,
  unit,
  type CabinGeometry,
} from './cabin-geometry';
import { ClassGlow } from './class-glow';
import { Suites } from './suites';
import { Pins, type Pin, type PinNodes } from './pins';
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
  /**
   * Camera: zoom 0 = the whole aircraft, 1 = close over the seats; yaw orbits around it.
   * `seat` flies down to that seat instead.
   */
  view: RefObject<{ zoom: number; yaw: number; seat: string | null }>;
  /** The sky outside, at the departure time. */
  palette: SkyPalette;
  /** Page elements held over places in the cabin: cabin labels and the seat card. */
  pins: readonly Pin[];
  pinNodes: PinNodes;
  /** The seat under the mouse, or null. */
  onPoint: (seat: Seat | null) => void;
  /** Rows of the cabin to light up. */
  highlight: readonly number[] | null;
  /** Changes whenever `focus` or `view` does, so a still scene redraws. */
  focusKey: number;
  onPick: (seat: Seat) => void;
  onReady: () => void;
  onContextLost: () => void;
  onSlow: () => void;
}

const FOV = 42;
const LOOK = new Vector3(0, 0.85, 0.52).normalize();
const UP = new Vector3(0, 1, 0);

export default function CabinScene(props: CabinSceneProps) {
  const { settings, still } = props;
  const maxDpr = Math.max(settings.dpr.min, Math.min(window.devicePixelRatio, settings.dpr.max));
  return (
    <Canvas
      aria-hidden="true"
      frameloop={still ? 'demand' : 'always'}
      dpr={maxDpr}
      camera={{ position: [0, 8, 6], fov: FOV, near: 0.3, far: SKY_RADIUS * 2 }}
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
      <hemisphereLight args={['#ffffff', props.palette.cloudShade, 1.2]} />
      <directionalLight position={[6, 12, 4]} intensity={1.5} />
      <directionalLight position={[-8, 5, -10]} intensity={0.9} color={props.palette.sun} />
      <Cloudscape
        palette={props.palette}
        clusters={Math.round(props.settings.clouds * 1.8)}
        puffs={props.settings.puffs}
        still={still}
        level={-14}
      />
      {props.highlight ? <ClassGlow geometry={geometry} rows={props.highlight} /> : null}
      <Pins geometry={geometry} pins={props.pins} nodes={props.pinNodes} />
      <Suites seats={props.seats} geometry={geometry} clock={clock} still={still} />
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
        onPoint={props.onPoint}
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
  view,
  focusKey,
  onReady,
  onContextLost,
}: CabinSceneProps & { geometry: CabinGeometry; clock: Clock & { current: number } }) {
  const canvas = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const frames = useRef(0);
  const z = useRef<number | null>(null);
  const zoom = useRef<number | null>(null);
  const yaw = useRef<number | null>(null);
  /** 0 = the orbiting camera, 1 = arrived at the seat. */
  const arrival = useRef<number | null>(null);
  const seatAt = useRef<{ x: number; z: number } | null>(null);
  const seatEye = useMemo(() => new Vector3(), []);
  const seatLook = useMemo(() => new Vector3(), []);
  const extent = useMemo(() => airframeExtent(geometry), [geometry]);
  const look = useMemo(() => new Vector3(), []);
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
    const close = Math.min(18, Math.max(6, fit));
    // Far enough to see the whole aircraft, nose to tail and wing tip to wing tip.
    const half = (Math.max(extent.length, extent.span) / 2) * 1.08;
    const far = Math.max(close + 2, half / (Math.tan((lens * Math.PI) / 360) * Math.min(1, aspect)));
    const settle = (ref: { current: number | null }, wanted: number, speed: number) => {
      ref.current = still || ref.current === null ? wanted : damp(ref.current, wanted, speed, dt);
      return ref.current;
    };
    const k = easeInOut(settle(zoom, view.current.zoom, 5));
    const turn = settle(yaw, view.current.yaw, 6);
    const wanted = front + 2 + focus.current * Math.max(0, rear - front - 4);
    const along = settle(z, wanted, 6);
    const distance = lerp(far, close, k);

    target.set(0, lerp(-0.6, 0, k), lerp(extent.centre, along, k));
    look.copy(LOOK).applyAxisAngle(UP, turn);
    eye.copy(look).multiplyScalar(distance).add(target);
    const chosen = view.current.seat ? geometry.seats.get(view.current.seat) : undefined;
    if (chosen) {
      const from = seatAt.current ?? chosen;
      // Glide between seats rather than jumping.
      seatAt.current = {
        x: still ? chosen.x : damp(from.x, chosen.x, 5, dt),
        z: still ? chosen.z : damp(from.z, chosen.z, 5, dt),
      };
    }
    const a = easeInOut(settle(arrival, chosen ? 1 : 0, 2.6));
    if (a > 0.001 && seatAt.current) {
      // Behind and above the shoulder, looking forward past the seat.
      seatLook.set(seatAt.current.x, 0.55, seatAt.current.z - 0.35);
      seatEye.set(seatAt.current.x * 0.5, 3.1, seatAt.current.z + 1.9);
      eye.lerp(seatEye, a);
      target.lerp(seatLook, a);
    }
    const t = still ? 1 : unit(clock.current / INTRO.flight);
    if (t < 1) {
      // The one hero move: from outside, off the nose, down into the cabin.
      const e = easeInOut(t);
      const outside = new Vector3(14, 4, extent.nose - 10);
      camera.position.lerpVectors(outside, eye, e);
      camera.position.y += Math.sin(e * Math.PI) * 4;
      target.lerpVectors(new Vector3(0, 0, front + 3), target.clone(), e);
    } else {
      camera.position.copy(eye);
    }
    camera.lookAt(target);
  });

  return null;
}
