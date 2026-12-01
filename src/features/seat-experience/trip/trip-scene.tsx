'use client';

import { Environment, Lightformer } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { CanvasTexture, SRGBColorSpace, type PerspectiveCamera } from 'three';

import { brand } from '@/config/brand';
import { getLivery, type LiveryId } from '@/config/liveries';
import type { AircraftType } from '@/contracts/flight';
import type { Seat } from '@/contracts/seat-map';
import { damp } from '@/features/three/parallax';
import type { TierSettings } from '@/features/three/quality';
import type { SkyPalette } from '@/features/three/sky';

import { easeInOut, lerp, unit } from '../cabin3d/cabin-geometry';
import type { WindowSight } from '../window/window-model';

import { CabinInterior } from './cabin-interior';
import { WINDOW_AHEAD, WINDOW_Y } from './cabin-shell';
import { interiorFor, type Interior } from './interior-model';
import { STAGES, type Stage } from './journey';
import { screenTexture, type ScreenText } from './screen-texture';
import { paintWindow, WINDOW_H, WINDOW_W } from './window-canvas';

export interface Look {
  yaw: number;
  pitch: number;
  /** Leaning in to the window. */
  close: boolean;
}

export interface TripSceneProps {
  aircraftType: AircraftType;
  liveryId: LiveryId;
  seat: Seat;
  sight: WindowSight;
  /** What the moving map shows. */
  screen: ScreenText;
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
const FOV = 74;
/** Narrower when leaning in, so the window fills the view. */
const CLOSE_FOV = 46;

export default function TripScene(props: TripSceneProps) {
  const { settings, still } = props;
  const dpr = Math.max(settings.dpr.min, Math.min(window.devicePixelRatio, settings.dpr.max));
  return (
    <Canvas
      aria-hidden="true"
      frameloop={still ? 'demand' : 'always'}
      dpr={dpr}
      camera={{ position: [0, 1.6, 2.4], fov: FOV, near: 0.05, far: 40 }}
      gl={{ antialias: settings.antialias, powerPreference: 'high-performance' }}
    >
      <World {...props} />
    </Canvas>
  );
}

function paneTexture() {
  const canvas = document.createElement('canvas');
  // Twice the painting size, so the view stays sharp close up.
  canvas.width = WINDOW_W * 2;
  canvas.height = WINDOW_H * 2;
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
  const isSuite = seat.classCode === 'BIZ';
  const { brandName, seat: seatName, from, to } = props.screen;
  const progress = (STAGES.indexOf(props.stage) + 0.2) / (STAGES.length - 0.6);
  const screen = useMemo(
    () => screenTexture({ brandName, seat: seatName, from, to }, progress),
    [brandName, seatName, from, to, progress],
  );
  useEffect(
    () => () => {
      screen.dispose();
    },
    [screen],
  );

  return (
    <>
      <color attach="background" args={[palette.haze]} />
      <Passenger {...props} interior={interior} panes={panes} isSuite={isSuite} />
      {/* Warm cabin light, dimmer at night so the lamps carry the room. */}
      <hemisphereLight args={[brand.cabin.panel, brand.suite.woodDark, night ? 0.75 : 0.8]} />
      <pointLight position={[0, 1.75, -0.6]} color={brand.suite.lamp} intensity={night ? 1 : 0.85} distance={5} />
      <pointLight position={[0, 1.75, 1.4]} color={brand.suite.lamp} intensity={night ? 0.4 : 0.8} distance={4} />
      <directionalLight
        position={[sunX * 4, 2.4, -1]}
        color={palette.sun}
        intensity={palette.sunIntensity * 0.35}
      />
      {/* Soft reflections for the wood, brass and screens. */}
      <Environment resolution={64} frames={1}>
        <color attach="background" args={[brand.cabin.trim]} />
        <Lightformer position={[0, 4, 0]} rotation={[Math.PI / 2, 0, 0]} scale={6} intensity={1.4} color={brand.suite.lamp} />
        <Lightformer position={[sunX * 5, 1, 0]} rotation={[0, (-sunX * Math.PI) / 2, 0]} scale={[8, 1, 1]} intensity={night ? 0.5 : 2} color={palette.horizon} />
      </Environment>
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
        screen={screen}
        isSuite={isSuite}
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
  isSuite,
  seat,
}: TripSceneProps & {
  isSuite: boolean;
  interior: Interior;
  panes: Record<'own' | 'other', ReturnType<typeof paneTexture>>;
}) {
  const canvas = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const time = useRef(0);
  const painted = useRef(-1);
  /** 0 = in the seat, 1 = leaning in to the window. */
  const lean = useRef(0);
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

  useFrame(({ camera, scene, invalidate: redraw }, delta) => {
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
    const { x, back } = interior;
    // A suite is entered at its seat; elsewhere the passenger walks down the aisle.
    const aisleX = isSuite ? x : interior.aisleX;
    const startZ = isSuite ? -0.5 : Math.min(back - 0.3, 2.4);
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
    const wanted = view.close ? 1 : 0;
    lean.current = still ? wanted : damp(lean.current, wanted, 4, Math.min(delta, 0.05));
    const k = easeInOut(unit(lean.current)) * sit;
    if (k > 0) {
      const wall = seat.side === 'left' ? -1 : 1;
      camera.position.x = lerp(camera.position.x, wall * (interior.halfWidth - 0.56), k);
      camera.position.y = lerp(camera.position.y, WINDOW_Y, k);
      camera.position.z = lerp(camera.position.z, -WINDOW_AHEAD, k);
    }
    const furniture = scene.getObjectByName('furniture');
    if (furniture) furniture.visible = k < 0.5;
    const lens = camera as PerspectiveCamera;
    const fov = lerp(FOV, CLOSE_FOV, k);
    if (Math.abs(lens.fov - fov) > 0.01) {
      lens.fov = fov;
      lens.updateProjectionMatrix();
    }
    if (still && Math.abs(lean.current - wanted) > 0.001) redraw();
  });

  return null;
}
