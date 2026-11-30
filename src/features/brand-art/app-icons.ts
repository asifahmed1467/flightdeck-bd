/** Icon files listed in the web app manifest. `safe` keeps maskable art inside the safe zone. */
export const APP_ICONS = [
  { file: 'icon-192.png', size: 192, safe: 0.86, purpose: 'any' },
  { file: 'icon-512.png', size: 512, safe: 0.86, purpose: 'any' },
  { file: 'maskable-512.png', size: 512, safe: 0.68, purpose: 'maskable' },
] as const;
