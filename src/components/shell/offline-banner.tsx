'use client';

import { useSyncExternalStore } from 'react';

import { useI18n } from '@/i18n/i18n-provider';

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

/** Reads navigator.onLine; the server snapshot assumes online. */
export function useIsOffline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => !navigator.onLine,
    () => false,
  );
}

/** Polite, non-blocking banner shown while the device is offline. */
export function OfflineBanner() {
  const offline = useIsOffline();
  const { t } = useI18n();

  return (
    <div role="status" aria-live="polite" className="px-safe">
      {offline ? (
        <div className="mx-auto mt-3 flex max-w-5xl items-start gap-3 rounded-control border border-warning bg-surface-raised px-4 py-3">
          <svg
            viewBox="0 0 24 24"
            width={24}
            height={24}
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-warning"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinecap="round"
          >
            <path d="M3 9a14 14 0 0 1 18 0 M6.5 12.5a9 9 0 0 1 11 0 M10 16a4 4 0 0 1 4 0 M12 19.5h.01 M4 4l16 16" />
          </svg>
          <p className="flex flex-col">
            <strong className="font-semibold">{t.states.offline.title}</strong>
            <span className="text-small text-ink-muted">{t.states.offline.body}</span>
          </p>
        </div>
      ) : null}
    </div>
  );
}
