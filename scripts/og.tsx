/**
 * Draws the share images (public/og/og-en.png, og-bn.png) from brand.ts and the dictionaries,
 * with original art only. A real browser does the rendering because Bangla needs proper text
 * shaping, which next/og cannot do.
 *
 * Run after a rebrand or a headline change, after at least one `pnpm build` (it reuses the fonts
 * that build downloaded):  pnpm exec tsx scripts/og.tsx
 */
import { mkdir, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

import { chromium } from '@playwright/test';
import { renderToStaticMarkup } from 'react-dom/server';

import { brand } from '../src/config/brand';
import { BrandIcon } from '../src/features/brand-art/brand-icon';
import { OG_SIZE } from '../src/features/seo/share-metadata';
import { locales, type Locale } from '../src/i18n/config';
import { getDictionary } from '../src/i18n/get-dictionary';

const ROOT = process.cwd();
const STATIC = path.join(ROOT, '.next', 'static');

/** The build's @font-face rules for our two faces, with the files inlined. */
async function fontFaces(): Promise<string> {
  const files = (await readdir(STATIC, { recursive: true })).filter((file) => file.endsWith('.css'));
  const rules: string[] = [];
  for (const file of files) {
    const full = path.join(STATIC, file);
    for (const [rule] of (await readFile(full, 'utf8')).matchAll(/@font-face\s*\{[^}]*\}/g)) {
      const source = /url\(["']?([^"')?]+\.woff2)[^)]*\)/.exec(rule);
      if (!source?.[1] || !/Hind Siliguri|Outfit/.test(rule)) continue;
      const fontPath = source[1].startsWith('/_next/static/')
        ? path.join(STATIC, source[1].slice('/_next/static/'.length))
        : path.resolve(path.dirname(full), source[1]);
      const data = (await readFile(fontPath)).toString('base64');
      rules.push(rule.replace(source[0], `url(data:font/woff2;base64,${data})`));
    }
  }
  if (rules.length === 0) throw new Error('No fonts found. Run `pnpm build` first.');
  return rules.join('\n');
}

function Card({ locale }: { locale: Locale }) {
  const { colors, name } = brand;
  const copy = getDictionary(locale).landing;
  return (
    <div className="card">
      <svg className="art" viewBox="0 0 1200 630">
        {/* Sun over a braided delta river, framed by running stitches. */}
        <circle cx="1010" cy="170" r="84" fill={colors.accent} />
        <path d="M0 500Q300 450 600 495T1200 470V630H0Z" fill={colors.primaryStrong} />
        <path
          d="M900 470C820 505 1010 530 920 565S700 590 760 640"
          fill="none"
          stroke={colors.surfaceSunken}
          strokeWidth="34"
          strokeLinecap="round"
        />
        <path
          d="M920 565C1010 585 1070 600 1090 640"
          fill="none"
          stroke={colors.surfaceSunken}
          strokeWidth="14"
          strokeLinecap="round"
        />
        <rect
          x="24"
          y="24"
          width="1152"
          height="582"
          rx="28"
          fill="none"
          stroke={colors.thread}
          strokeWidth="5"
          strokeDasharray="18 12"
          strokeLinecap="round"
        />
      </svg>
      <div className="text">
        <div className="brand">
          <div className="mark">
            <BrandIcon size={96} safe={0.92} />
          </div>
          <span>{name[locale]}</span>
        </div>
        <h1>{copy.headline}</h1>
        <p>{copy.cta}</p>
      </div>
    </div>
  );
}

async function main() {
  const { colors } = brand;
  const faces = await fontFaces();
  const out = path.join(ROOT, 'public', 'og');
  await mkdir(out, { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: OG_SIZE });
    for (const locale of locales) {
      const family = locale === 'bn' ? "'Hind Siliguri', Outfit" : "Outfit, 'Hind Siliguri'";
      const css = `${faces}
        *{margin:0;box-sizing:border-box}
        .card{position:relative;width:${OG_SIZE.width}px;height:${OG_SIZE.height}px;background:${colors.primary};color:${colors.onPrimary};font-family:${family},sans-serif;overflow:hidden}
        .art{position:absolute;inset:0}
        .text{position:absolute;left:80px;top:70px;width:820px;display:flex;flex-direction:column;gap:32px}
        .brand{display:flex;align-items:center;gap:20px;font-size:40px;font-weight:600}
        .mark{width:96px;height:96px;border-radius:24px;overflow:hidden;border:2px solid ${colors.thread}}
        h1{font-size:76px;line-height:1.2;font-weight:600}
        p{align-self:flex-start;font-size:32px;font-weight:600;background:${colors.surface};color:${colors.primaryStrong};padding:14px 30px;border-radius:14px}`;
      await page.setContent(
        `<!doctype html><html lang="${locale}"><style>${css}</style><body>${renderToStaticMarkup(<Card locale={locale} />)}</body></html>`,
      );
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(out, `og-${locale}.png`) });
      console.log(`wrote public/og/og-${locale}.png`);
    }
  } finally {
    await browser.close();
  }
}

await main();
