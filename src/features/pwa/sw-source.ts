/**
 * The service worker, as text, so each build gets its own version and cache names.
 *
 * What it stores: build assets (/_next/static), the offline page, and the HTML of /book, /trips
 * and saved boarding passes. It never reads or stores anything under /api/ or from another
 * origin; pass data itself lives in the pass store (localStorage).
 *
 * Pages are network-first. A stored page keeps its own CSP header, so its script nonces match.
 * A new version waits until the old tabs are closed, so a page never loses its own assets.
 */
import { CACHE_PREFIX, PAGES_PREFIX, STATIC_PREFIX } from './cache-names';

export const OFFLINE_PATH = '/offline';

export function serviceWorkerSource(version: string): string {
  const config = JSON.stringify({
    prefix: CACHE_PREFIX,
    pagesPrefix: PAGES_PREFIX,
    pages: PAGES_PREFIX + version,
    assets: STATIC_PREFIX + version,
    offline: OFFLINE_PATH,
  });
  return `'use strict';
const C = ${config};
const PAGE = /^\\/(book|offline|trips(\\/[A-Z0-9]{6})?)$/;
const ASSET = /\\/_next\\/static\\/[A-Za-z0-9_.~\\/%-]+?\\.(?:js|css|woff2)/g;
const FONT = /url\\(\\s*["']?([^"')]+\\.woff2)/g;
/** Raised on logout, so a page being saved at that moment is dropped. */
let epoch = 0;

async function keepAsset(cache, url) {
  if (await cache.match(url)) return;
  const response = await fetch(url);
  if (!response.ok) throw new Error('asset ' + response.status);
  await cache.put(url, response.clone());
  if (!url.endsWith('.css')) return;
  const base = new URL(url, self.location.origin);
  const fonts = [...(await response.text()).matchAll(FONT)].map((m) => new URL(m[1], base).pathname);
  await Promise.all(fonts.map((font) => keepAsset(cache, font)));
}

/** Stores a page together with the files it needs to start. */
async function keep(path) {
  if (!PAGE.test(path)) return;
  const started = epoch;
  const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', headers: { accept: 'text/html' } });
  if (!response.ok || response.redirected) throw new Error('page ' + response.status);
  const html = await response.clone().text();
  const assets = await caches.open(C.assets);
  await Promise.all([...new Set(html.match(ASSET) || [])].map((url) => keepAsset(assets, url)));
  if (started !== epoch) return;
  await (await caches.open(C.pages)).put(path, response);
}

/** The offline page, plus every page an older version had saved. */
async function install() {
  await keep(C.offline);
  for (const name of await caches.keys()) {
    if (!name.startsWith(C.pagesPrefix) || name === C.pages) continue;
    const saved = await (await caches.open(name)).keys();
    await Promise.allSettled(saved.map((request) => keep(new URL(request.url).pathname)));
  }
}

async function activate() {
  const names = await caches.keys();
  const old = names.filter((n) => n.startsWith(C.prefix) && n !== C.pages && n !== C.assets);
  await Promise.all(old.map((n) => caches.delete(n)));
  await self.clients.claim();
}

async function clear() {
  epoch += 1;
  const names = await caches.keys();
  await Promise.all(names.filter((n) => n.startsWith(C.prefix)).map((n) => caches.delete(n)));
  await keep(C.offline);
}

async function drop(path) {
  epoch += 1;
  await (await caches.open(C.pages)).delete(path, { ignoreVary: true });
}

async function page(event, url) {
  try {
    const response = await fetch(event.request);
    // Refresh the stored copy of a page that is worth having offline.
    if (response.ok && !url.search && PAGE.test(url.pathname)) event.waitUntil(keep(url.pathname).catch(() => {}));
    return response;
  } catch {
    const cache = await caches.open(C.pages);
    const saved = await cache.match(url.pathname, { ignoreVary: true });
    if (saved) return saved;
    if (url.pathname !== C.offline && (await cache.match(C.offline, { ignoreVary: true }))) {
      return Response.redirect(C.offline, 302);
    }
    return Response.error();
  }
}

async function asset(event) {
  const cache = await caches.open(C.assets);
  const saved = await cache.match(event.request, { ignoreVary: true });
  if (saved) return saved;
  const response = await fetch(event.request);
  if (response.ok) event.waitUntil(cache.put(event.request, response.clone()));
  return response;
}

self.addEventListener('install', (event) => event.waitUntil(install()));
self.addEventListener('activate', (event) => event.waitUntil(activate()));

self.addEventListener('message', (event) => {
  const data = event.data || {};
  let task = null;
  if (data.type === 'keep') task = keep(data.path);
  else if (data.type === 'drop') task = drop(data.path);
  else if (data.type === 'clear') task = clear();
  if (task) event.waitUntil(task.catch(() => {}));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') event.respondWith(page(event, url));
  else if (url.pathname.startsWith('/_next/static/')) event.respondWith(asset(event));
});
`;
}
