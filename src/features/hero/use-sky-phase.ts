import { useEffect, useState } from 'react';

import { skyPhaseAt, type SkyPhase } from '@/features/three/sky';

/** Dhaka's current sky, re-checked every minute. `initial` comes from the server render. */
export function useSkyPhase(initial: SkyPhase): SkyPhase {
  const [phase, setPhase] = useState(initial);
  useEffect(() => {
    const update = () => {
      setPhase(skyPhaseAt(new Date()));
    };
    const first = setTimeout(update, 0);
    const timer = setInterval(update, 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);
  return phase;
}
