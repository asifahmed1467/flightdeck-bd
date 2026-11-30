import { useCallback, useEffect, useState } from 'react';

/** Whole seconds left of a wait; `start(n)` begins it, 0 means no wait. */
export function useCountdown(): [number, (seconds: number) => void] {
  const [left, setLeft] = useState(0);
  const running = left > 0;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      setLeft((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [running]);
  const start = useCallback((seconds: number) => {
    setLeft(seconds);
  }, []);
  return [left, start];
}
