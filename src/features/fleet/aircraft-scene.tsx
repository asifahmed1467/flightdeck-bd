'use client';

import { OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { useEffect } from 'react';

import { getLivery, type LiveryId } from '@/config/liveries';
import { AdaptiveDpr } from '@/features/three/adaptive-dpr';
import { cabinStretch, type AircraftShape } from '@/features/three/aircraft/geometry';
import { ProceduralAircraft } from '@/features/three/aircraft/procedural-aircraft';
import type { TierSettings } from '@/features/three/quality';

export interface AircraftSceneProps {
  shape: AircraftShape;
  liveryId: LiveryId;
  /** Real body length, so a longer type looks longer. */
  lengthM: number;
  settings: TierSettings;
  /** Reduced motion: no slow turn and no spinning propellers. */
  still: boolean;
  onContextLost: () => void;
  onSlow: () => void;
}

/** One aircraft to orbit. The hero motion is a slow turntable. */
export default function AircraftScene(props: AircraftSceneProps) {
  const { settings, still, shape, liveryId, lengthM } = props;
  const maxDpr = Math.max(settings.dpr.min, Math.min(window.devicePixelRatio, settings.dpr.max));
  return (
    <Canvas
      aria-hidden="true"
      frameloop={still ? 'demand' : 'always'}
      dpr={maxDpr}
      camera={{ position: [8, 3.5, -8], fov: 40 }}
      gl={{ antialias: settings.antialias }}
    >
      {still ? null : <AdaptiveDpr min={settings.dpr.min} max={maxDpr} onSlow={props.onSlow} />}
      <ContextWatch onLost={props.onContextLost} />
      <hemisphereLight args={['#ffffff', '#8a7f6a', 1.8]} />
      <directionalLight position={[6, 10, 4]} intensity={1.5} />
      <ProceduralAircraft
        shape={shape}
        stretch={cabinStretch({ kind: shape, specs: { lengthM } })}
        livery={getLivery(liveryId)}
        segments={settings.segments}
        animate={!still}
      />
      <OrbitControls enableZoom={false} enablePan={false} autoRotate={!still} autoRotateSpeed={0.8} />
    </Canvas>
  );
}

function ContextWatch({ onLost }: { onLost: () => void }) {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    const lost = (event: Event) => {
      event.preventDefault();
      onLost();
    };
    canvas.addEventListener('webglcontextlost', lost);
    return () => {
      canvas.removeEventListener('webglcontextlost', lost);
    };
  }, [canvas, onLost]);
  return null;
}
