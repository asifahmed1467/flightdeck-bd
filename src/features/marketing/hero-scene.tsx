'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Vector3, type Group, type PerspectiveCamera } from 'three';

import { brand } from '@/config/brand';
import { getLivery } from '@/config/liveries';
import { AdaptiveDpr } from '@/features/three/adaptive-dpr';
import { ProceduralAircraft } from '@/features/three/aircraft/procedural-aircraft';
import { Cloudscape, SKY_RADIUS } from '@/features/three/cloudscape';
import { damp } from '@/features/three/parallax';
import type { TierSettings } from '@/features/three/quality';
import { skyPalettes } from '@/features/three/sky';

export interface HeroSceneProps {
  settings: TierSettings;
  still: boolean;
  onReady: () => void;
  onContextLost: () => void;
  onSlow: () => void;
}

/** Always golden hour: the most flattering light, and it suits the navy site. */
const PALETTE = skyPalettes.sunset;

/** An aircraft cruising above the clouds. Decorative: the page says everything in text. */
export default function HeroScene(props: HeroSceneProps) {
  const { settings, still } = props;
  const maxDpr = Math.max(settings.dpr.min, Math.min(window.devicePixelRatio, settings.dpr.max));
  return (
    <Canvas
      aria-hidden="true"
      frameloop={still ? 'demand' : 'always'}
      dpr={maxDpr}
      camera={{ position: [-8, 2, -8], fov: 34, near: 0.3, far: SKY_RADIUS * 2 }}
      gl={{ antialias: settings.antialias, powerPreference: 'high-performance' }}
      // The page scrolls normally over the picture.
      style={{ pointerEvents: 'none' }}
    >
      {still ? null : <AdaptiveDpr min={settings.dpr.min} max={maxDpr} onSlow={props.onSlow} />}
      <Flight {...props} />
    </Canvas>
  );
}

function Flight({ settings, still, onReady, onContextLost }: HeroSceneProps) {
  const canvas = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const plane = useRef<Group>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const eased = useRef({ x: 0, y: 0 });
  const frames = useRef(0);
  const time = useRef(0);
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
    if (still) return;
    const move = (event: PointerEvent) => {
      pointer.current = {
        x: event.clientX / window.innerWidth - 0.5,
        y: event.clientY / window.innerHeight - 0.5,
      };
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      window.removeEventListener('pointermove', move);
    };
  }, [still]);

  useFrame(({ camera, size }, delta) => {
    const dt = Math.min(delta, 0.05);
    time.current += dt;
    if (frames.current <= 2) {
      frames.current += 1;
      if (frames.current > 2) onReady();
      else invalidate();
    }
    const t = still ? 0 : time.current;
    const body = plane.current;
    if (body) {
      body.position.y = Math.sin(t * 0.7) * 0.12;
      body.rotation.z = Math.sin(t * 0.45) * 0.06;
      body.rotation.x = Math.sin(t * 0.55) * 0.018;
    }
    eased.current.x = damp(eased.current.x, pointer.current.x, 3, dt);
    eased.current.y = damp(eased.current.y, pointer.current.y, 3, dt);
    const aspect = size.width / Math.max(1, size.height);
    const wide = aspect > 1.2;
    // Wide screens: the aircraft sits to the right of the headline. Tall: above it.
    const half = Math.tan(((camera as PerspectiveCamera).fov * Math.PI) / 360);
    const distance = wide ? 19 : Math.max(12, 5.4 / (half * aspect));
    const angle = -0.9 + Math.sin(t * 0.11) * 0.12 + eased.current.x * 0.25;
    camera.position.set(
      Math.sin(angle) * distance,
      distance * 0.13 - eased.current.y * 1.2,
      -Math.cos(angle) * distance,
    );
    // Look to the aircraft's side so it frames off-centre.
    const shift = wide ? distance * half * aspect * 0.43 : 0;
    const drop = distance * half * (wide ? 0.22 : 0.66);
    target.set(Math.cos(angle) * shift, -drop, Math.sin(angle) * shift);
    camera.lookAt(target);
  });

  return (
    <>
      <hemisphereLight args={[PALETTE.zenith, PALETTE.cloudShade, 1.1]} />
      <directionalLight position={[-6, 4, -10]} intensity={2.6} color={PALETTE.sun} />
      <directionalLight position={[-9, 7, -2]} intensity={1.1} color={brand.cabin.panel} />
      <Cloudscape
        palette={PALETTE}
        clusters={settings.clouds}
        puffs={settings.puffs}
        still={still}
        level={-9}
      />
      <group ref={plane}>
        <ProceduralAircraft
          shape="jet"
          livery={getLivery(brand.defaultLivery)}
          segments={settings.segments}
          animate={!still}
          navLights
        />
      </group>
    </>
  );
}
