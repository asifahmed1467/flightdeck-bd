import { Hind_Siliguri, Outfit } from 'next/font/google';

/**
 * Self-hosted at build time by next/font (no request to Google from the
 * browser). `display: 'swap'` keeps text visible while fonts load.
 * Note: `pnpm build` downloads the files once, so it needs network access.
 * No `fallback` lists here: globals.css composes the stacks so Bengali glyphs
 * fall through to Hind Siliguri before any system font.
 */

/** Bangla face (also covers Latin and the ৳ sign). */
export const bangla = Hind_Siliguri({
  weight: ['400', '600'],
  subsets: ['bengali', 'latin'],
  display: 'swap',
  variable: '--font-bangla',
});

/** Clean geometric Latin face. */
export const latin = Outfit({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-latin',
});
