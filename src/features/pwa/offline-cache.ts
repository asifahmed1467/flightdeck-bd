/**
 * The page side of the service worker: ask it to keep or forget saved pages. Every call is a
 * no-op without a worker (development, mock mode, unsupported browsers).
 */
import { PAGES_PREFIX } from './cache-names';

/**
 * Only one worker can control "/". Mock mode needs public/mockServiceWorker.js there, and
 * development must not serve stale builds, so the app worker runs in real production builds only.
 */
export function offlineEnabled(): boolean {
  return (
    process.env.NODE_ENV === 'production' &&
    process.env.NEXT_PUBLIC_API_MOCKING !== 'enabled' &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator
  );
}

type Message = { type: 'keep' | 'drop'; path: string } | { type: 'clear' };

function tell(message: Message): void {
  if (!offlineEnabled()) return;
  void navigator.serviceWorker.ready.then((registration) => {
    registration.active?.postMessage(message);
  });
}

export function keepOffline(path: string): void {
  tell({ type: 'keep', path });
}

export function dropOffline(path: string): void {
  tell({ type: 'drop', path });
}

/** After logout. Pages are deleted here too, in case no worker is running to hear the message. */
export function clearOfflineCaches(): void {
  if (typeof caches !== 'undefined') {
    void caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((n) => n.startsWith(PAGES_PREFIX)).map((n) => caches.delete(n))),
      )
      .catch(() => undefined);
  }
  tell({ type: 'clear' });
}
