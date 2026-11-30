'use client';

import { useEffect } from 'react';

import { offlineEnabled } from './offline-cache';

/** Registers the service worker after the page has loaded, so it never competes with first paint. */
export function PwaRegister() {
  useEffect(() => {
    if (!offlineEnabled()) return;
    const register = () => {
      // Failure only means no offline support; the app works the same.
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => undefined);
    };
    if (document.readyState === 'complete') {
      register();
      return;
    }
    window.addEventListener('load', register, { once: true });
    return () => {
      window.removeEventListener('load', register);
    };
  }, []);
  return null;
}
