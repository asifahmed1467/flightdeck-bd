'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';

import { getLivery, type LiveryId } from '@/config/liveries';
import type { AircraftType } from '@/contracts/flight';
import type { Seat } from '@/contracts/seat-map';
import type { TierSettings } from '@/features/three/quality';
import type { SkyPalette } from '@/features/three/sky';

import { easeInOut, unit } from '../cabin3d/cabin-geometry';
import type { WindowSight } from '../window/window-model';

import { CabinInterior } from './cabin-interior';
import { interiorFor, type Interior } from './interior-model';
import type { Stage } from './journey';
import { paintWindow, WINDOW_H, WINDOW_W } from './window-canvas';

export interface Look {
  yaw: number;
  pitch: number;
}

export interface TripSceneProps {
  aircraftType: AircraftType;
  liveryId: LiveryId;
  seat: Seat;
  sight: WindowSight;
  stage: Stage;
  palette: SkyPalette;
  sunSide: 'left' | 'right';
  settings: TierSettings;
  /** Reduced motion: no walk down the aisle, no moving scenery. */
  still: boolean;
  look: RefObject<Look>;
  /** Changes whenever `look` does, so a still scene redraws. */
  lookKey: string;
  onReady: () => void;
  onContextLost: () => void;
}

const WALK_SECONDS = 3.6;
const EYE_Y = 1.2;

export default function TripScene(props: TripSceneProps) {
  const { settings, still } = props;
  const dpr = Math.max(settings.dpr.min, Math.min(window.devicePixelRatio, settings.dpr.max));
  return (
    <Canvas
      aria-hidden="true"
      frameloop={still ? 'demand' : 'always'}
      dpr={dpr}
      camera={{ position: [0, 1.6, 2.4], fov: 74, near: 0.05, far: 40 }}
      gl={{ antialias: settings.antialias, powerPreference: 'high-performance' }}
    >
      <World {...props} />
    </Canvas>
  );
}

function paneTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = WINDOW_W;
  canvas.height = WINDOW_H;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return { context: canvas.getContext('2d'), texture };
}

function World(props: TripSceneProps) {
  const { aircraftType, seat, palette, sunSide, settings } = props;
  const interior = useMemo(() => interiorFor(aircraftType.layout, seat), [aircraftType, seat]);
  const panes = useMemo(() => ({ own: paneTexture(), other: paneTexture() }), []);
  useEffect(
    () => () => {
      panes.own.texture.dispose();
      panes.other.texture.dispose();
    },
    [panes],
  );
  const night = palette.stars;
  const sunX = sunSide === 'left' ? -1 : 1;

  return (
    <>
      <color attach="background" args={[palette.haze]} />
      <Passenger {...props} interior={interior} panes={panes} />
      <hemisphereLight args={['#fff8ee', '#6f6553', night ? 0.55 : 1.15]} />
      <pointLight position={[0, 1.7, -0.4]} color="#ffe9c8" intensity={night ? 0.7 : 0.9} distance={5} />
      <directionalLight
        position={[sunX * 4, 2.4, -1]}
        color={palette.sun}
        intensity={palette.sunIntensity * 0.7}
      />
      {night ? null : (
        // Sunlight spilling in from the sunny side.
        <pointLight
          position={[sunX * (interior.halfWidth - 0.15), 1.1, -0.35]}
          color={palette.sun}
          intensity={1.1}
          distance={2.2}
        />
      )}
      <CabinInterior
        interior={interior}
        side={seat.side}
        ownWindow={panes.own.texture}
        otherWindow={panes.other.texture}
        segments={settings.segments}
        night={night}
      />
    </>
  );
}

/** The eyes: the walk down the aisle, then sitting and looking around. Also moves the sky. */
function Passenger({
  interior,
  panes,
  sight,
  stage,
  palette,
  liveryId,
  aircraftType,
  still,
  look,
  lookKey,
  onReady,
  onContextLost,
}: TripSceneProps & {
  interior: Interior;
  panes: Record<'own' | 'other', ReturnType<typeof paneTexture>>;
}) {
  const canvas = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const time = useRef(0);
  const painted = useRef(-1);
  const frames = useRef(0);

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

  // A new moment of the flight, or a new direction: draw again at once.
  useEffect(() => {
    painted.current = -1;
    invalidate();
  }, [stage, palette, sight, invalidate]);
  useEffect(() => {
    invalidate();
  }, [lookKey, invalidate]);

  useFrame(({ camera }, delta) => {
    time.current += Math.min(delta, 0.05);
    const t = time.current;
    if (frames.current <= 2) {
      frames.current += 1;
      if (frames.current > 2) onReady();
      else invalidate();
    }

    // The sky is repainted about twenty times a second, enough for drifting cloud.
    if (painted.current < 0 || (!still && t - painted.current > 0.05)) {
      painted.current = t;
      for (const [name, pane] of Object.entries(panes)) {
        if (!pane.context) continue;
        paintWindow(pane.context, {
          stage,
          palette,
          sight,
          livery: getLivery(liveryId),
          jet: aircraftType.kind === 'jet',
          own: name === 'own',
          time: still ? 3 : t,
        });
        pane.texture.needsUpdate = true;
      }
    }

    const walk = still ? 1 : unit(t / WALK_SECONDS);
    const along = easeInOut(unit(walk / 0.68));
    const sit = easeInOut(unit((walk - 0.68) / 0.32));
    const { x, aisleX, back } = interior;
    const startZ = Math.min(back - 0.3, 2.4);
    const walkZ = startZ + (-0.06 - startZ) * along;
    const bob = walk < 0.68 ? Math.abs(Math.sin(along * Math.PI * 5)) * 0.025 : 0;
    // A slight tremble on the ground and at power.
    const shake = still || walk < 1 || stage === 'cruise' ? 0 : stage === 'takeoff' ? 0.0035 : 0.0016;
    camera.position.set(
      aisleX + (x - aisleX) * sit,
      1.58 + (EYE_Y - 1.58) * sit + bob + Math.sin(t * 31) * shake,
      walkZ + (0.08 - walkZ) * sit,
    );
    const tilt = stage === 'takeoff' ? 0.05 : stage === 'descent' ? -0.03 : 0;
    const view = look.current;
    camera.rotation.order = 'YXZ';
    camera.rotation.set(
      -0.12 + (view.pitch + tilt + 0.12) * sit,
      view.yaw * sit,
      Math.sin(t * 23) * shake * 0.4,
    );
  });

  return null;
}
