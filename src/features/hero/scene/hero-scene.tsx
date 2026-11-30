'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import { Vector3, type Group } from 'three';

import { getLivery, type LiveryId } from '@/config/liveries';
import { AdaptiveDpr } from '@/features/three/adaptive-dpr';
import { ProceduralAircraft } from '@/features/three/aircraft/procedural-aircraft';
import { damp } from '@/features/three/parallax';
import type { TierSettings } from '@/features/three/quality';
import type { SkyPalette } from '@/features/three/sky';

import type { ParallaxTarget } from '../parallax-input';

import { Clouds } from './clouds';
import { Delta } from './delta';
import { PLANE_YAW } from './flight-path';
import { framePlane } from './framing';
import { SkyDome, sunDirection } from './sky-dome';

export interface HeroSceneProps {
  sky: SkyPalette;
  liveryId: LiveryId;
  settings: TierSettings;
  /** False for reduced motion: still frames, no parallax. */
  animate: boolean;
  parallax: RefObject<ParallaxTarget>;
  onReady: () => void;
  onContextLost: () => void;
  onSlow: () => void;
}

const CAMERA_Z = 15;
const LOOK_AT = new Vector3(0, 0, 0);

export default function HeroScene(props: HeroSceneProps) {
  const { settings } = props;
  // Never render more pixels than the screen has.
  const maxDpr = Math.max(settings.dpr.min, Math.min(window.devicePixelRatio, settings.dpr.max));
  return (
    <Canvas
      aria-hidden="true"
      frameloop={props.animate ? 'always' : 'demand'}
      dpr={maxDpr}
      camera={{ position: [0, 1.2, CAMERA_Z], fov: 40, near: 0.5, far: 900 }}
      gl={{ antialias: settings.antialias, powerPreference: 'high-performance' }}
      style={{ pointerEvents: 'none' }}
    >
      <Lifecycle onReady={props.onReady} onContextLost={props.onContextLost} />
      {props.animate ? <AdaptiveDpr min={settings.dpr.min} max={maxDpr} onSlow={props.onSlow} /> : null}
      <World {...props} />
    </Canvas>
  );
}

/** Reports the first drawn frames, and a lost context (so the poster takes over). */
function Lifecycle({ onReady, onContextLost }: Pick<HeroSceneProps, 'onReady' | 'onContextLost'>) {
  const canvas = useThree((state) => state.gl.domElement);
  const frames = useRef(0);

  useEffect(() => {
    // Removed on unmount, before R3F force-releases the context itself.
    const lost = (event: Event) => {
      event.preventDefault();
      onContextLost();
    };
    canvas.addEventListener('webglcontextlost', lost);
    return () => {
      canvas.removeEventListener('webglcontextlost', lost);
    };
  }, [canvas, onContextLost]);

  useFrame(({ invalidate }) => {
    if (frames.current > 2) return;
    frames.current += 1;
    // A still scene (frameloop="demand") needs a few frames before it is shown.
    if (frames.current > 2) onReady();
    else invalidate();
  });

  return null;
}

type WorldProps = Pick<HeroSceneProps, 'sky' | 'liveryId' | 'settings' | 'animate' | 'parallax'>;

function World({ sky, liveryId, settings, animate, parallax }: WorldProps) {
  const plane = useRef<Group>(null);
  const viewport = useThree((state) => state.viewport);
  const invalidate = useThree((state) => state.invalidate);
  const frame = framePlane(viewport.width, viewport.height);
  const sun = sunDirection(sky).multiplyScalar(20);

  // Still scene: redraw once the data: URL livery textures have decoded.
  useEffect(() => {
    if (animate) return;
    const timer = setTimeout(() => {
      invalidate();
    }, 250);
    return () => {
      clearTimeout(timer);
    };
  }, [animate, invalidate, sky]);

  useFrame(({ camera, clock }, delta) => {
    if (!animate) {
      camera.lookAt(LOOK_AT);
      return;
    }
    const dt = Math.min(delta, 0.1);
    const t = clock.elapsedTime;
    // The one hero camera move: it eases in from further back and above.
    const intro = Math.max(0, 1 - t / 3) ** 3;
    camera.position.x = damp(camera.position.x, parallax.current.x * 2.2, 2.5, dt);
    camera.position.y = damp(camera.position.y, 1.2 + parallax.current.y * 1.2 + intro * 3, 2.5, dt);
    camera.position.z = CAMERA_Z + intro * 6;
    camera.lookAt(LOOK_AT);
    if (plane.current) {
      plane.current.position.y = frame.y + Math.sin(t * 0.7) * 0.12;
      plane.current.rotation.z = Math.sin(t * 0.45) * 0.035;
    }
  });

  const speed = animate ? 1 : 0;

  return (
    <>
      <SkyDome sky={sky} />
      {/* A floor on the light levels keeps the aircraft readable at night. */}
      <hemisphereLight
        args={[sky.stars ? '#8fa3d0' : sky.zenith, sky.land, Math.max(sky.ambient, 0.8) * 1.6]}
      />
      <ambientLight intensity={Math.max(sky.ambient, 0.7) * 0.35} />
      <directionalLight
        position={[sun.x, Math.max(sun.y, 4), 12]}
        color={sky.sun}
        intensity={Math.max(sky.sunIntensity, 1)}
      />
      <Delta sky={sky} detail={settings.detail} speed={speed * 3.5} />
      <Clouds sky={sky} clusters={settings.clouds} puffs={settings.puffs} speed={speed * 5} />
      <group ref={plane} position={[frame.x, frame.y, 0]} scale={frame.scale}>
        <group rotation={[0.04, PLANE_YAW, 0]}>
          <ProceduralAircraft
            shape="turboprop"
            livery={getLivery(liveryId)}
            segments={settings.segments}
            animate={animate}
            navLights={sky.navLights}
            lowCost={!settings.detail}
          />
        </group>
      </group>
    </>
  );
}
