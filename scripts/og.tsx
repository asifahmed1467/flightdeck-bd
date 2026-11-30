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
import { AIRPORTS } from '../src/config/network';
import { BrandIcon } from '../src/features/brand-art/brand-icon';
import { arcPath, MAP_HEIGHT, MAP_WIDTH, OUTLINE_PATH, project } from '../src/features/routes/map-geometry';
import { OG_SIZE } from '../src/features/seo/share-metadata';
import { locales, type Locale } from '../src/i18n/config';
import { brandName, format } from '../src/i18n/dictionary';
import { localDigits } from '../src/i18n/digits';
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

const HUB = AIRPORTS.find((airport) => airport.iata === 'DAC');
const DESTINATION = AIRPORTS.find((airport) => airport.iata === 'CXB');

/** The route network behind the pass: the country, every route from Dhaka, the airports. */
function Network() {
  const { colors } = brand;
  if (!HUB) return null;
  const hub = project(HUB.lng, HUB.lat);
  return (
    <svg className="map" viewBox={`0 0 ${String(MAP_WIDTH)} ${String(MAP_HEIGHT)}`}>
      <path d={OUTLINE_PATH} fill={colors.primary} fillOpacity="0.07" stroke={colors.primary} strokeOpacity="0.4" strokeWidth="1.5" />
      {AIRPORTS.filter((airport) => airport.iata !== 'DAC').map((airport) => (
        <path
          key={airport.iata}
          d={arcPath(hub, project(airport.lng, airport.lat))}
          fill="none"
          stroke={colors.thread}
          strokeOpacity="0.75"
          strokeWidth="2"
          strokeDasharray="2 6"
          strokeLinecap="round"
        />
      ))}
      {AIRPORTS.map((airport) => {
        const at = project(airport.lng, airport.lat);
        const main = airport.iata === 'DAC';
        return (
          <g key={airport.iata}>
            <circle cx={at.x} cy={at.y} r={main ? 14 : 9} fill={colors.primary} fillOpacity="0.18" />
            <circle cx={at.x} cy={at.y} r={main ? 6 : 4} fill={main ? colors.accent : colors.primaryStrong} />
          </g>
        );
      })}
    </svg>
  );
}

/** Deterministic barcode bars. */
const BARS = Array.from({ length: 46 }, (_, i) => ({ x: i * 6.4, w: [2, 1, 3, 1, 2, 4, 1][(i * 5) % 7] ?? 2 }));

function Pass({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  const pass = t.seats.pass;
  const digits = (value: string | number) => localDigits(value, locale);
  if (!HUB || !DESTINATION) return null;
  const fields: [string, string, boolean?][] = [
    [pass.flight, `${brand.code} ${digits(141)}`],
    [pass.seat, digits('12A'), true],
    [pass.gate, digits(6)],
    [pass.boards, digits('09:20')],
    [pass.group, digits(1)],
    [pass.features.window, '✓'],
  ];
  return (
    <div className="pass">
      <div className="band">
        <span>{brandName(locale)}</span>
        <span>{pass.boardingPass}</span>
      </div>
      <div className="route">
        <div>
          <b>{HUB.iata}</b>
          <small>{HUB.city[locale]}</small>
        </div>
        <div className="flight">
          <svg viewBox="0 0 24 24" width="30" height="30">
            <path
              d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5Z"
              fill={brand.colors.thread}
              transform="rotate(90 12 12)"
            />
          </svg>
          <span>{format(pass.duration, { h: digits(1), m: digits(5) })}</span>
        </div>
        <div className="to">
          <b>{DESTINATION.iata}</b>
          <small>{DESTINATION.city[locale]}</small>
        </div>
      </div>
      <div className="fields">
        {fields.map(([label, value, strong]) => (
          <div key={label}>
            <small>{label}</small>
            <b className={strong ? 'strong' : undefined}>{value}</b>
          </div>
        ))}
      </div>
      <div className="tear" />
      <div className="foot">
        <svg width="296" height="40" viewBox="0 0 296 40">
          {BARS.map((bar) => (
            <rect key={bar.x} x={bar.x} y="0" width={bar.w} height="40" fill={brand.colors.ink} />
          ))}
        </svg>
        <span className="score">{format(t.landing.sample.score, { score: digits(92) })}</span>
      </div>
    </div>
  );
}

function Card({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  const highlights = Object.values(t.landing.highlights).map((item) => item.title);
  return (
    <div className="card">
      <div className="dots" />
      <Network />
      <div className="text">
        <div className="brand">
          <div className="mark">
            <BrandIcon size={64} safe={0.9} />
          </div>
          <span>{brandName(locale)}</span>
        </div>
        <p className="eyebrow">
          <i />
          {format(t.landing.network, { count: localDigits(AIRPORTS.length, locale) })}
        </p>
        <h1>{t.landing.metaTitle}</h1>
        <p className="tagline">{t.meta.tagline}</p>
        <ul>
          {highlights.map((title) => (
            <li key={title}>{title}</li>
          ))}
        </ul>
      </div>
      <Pass locale={locale} />
      <div className="rule" />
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
        *{margin:0;padding:0;box-sizing:border-box}
        .card{position:relative;width:${String(OG_SIZE.width)}px;height:${String(OG_SIZE.height)}px;overflow:hidden;color:${colors.ink};font-family:${family},sans-serif;
          background:radial-gradient(60% 70% at 8% 0%,${colors.primary}33 0%,transparent 70%),radial-gradient(45% 60% at 100% 100%,${colors.accent}2e 0%,transparent 70%),linear-gradient(135deg,${colors.surfaceRaised} 0%,${colors.surface} 45%,${colors.surfaceSunken} 100%)}
        .dots{position:absolute;inset:0;background-image:radial-gradient(${colors.primary}22 1.2px,transparent 1.2px);background-size:26px 26px;-webkit-mask-image:linear-gradient(90deg,transparent 0%,#000 55%)}
        .map{position:absolute;right:-10px;top:20px;height:600px;width:520px}
        .text{position:absolute;left:72px;top:64px;width:570px;display:flex;flex-direction:column;gap:22px}
        .brand{display:flex;align-items:center;gap:16px;font-size:30px;font-weight:700;letter-spacing:.04em}
        .mark{width:64px;height:64px;border-radius:18px;overflow:hidden;box-shadow:0 0 0 2px ${colors.thread}aa,0 10px 30px #0008}
        .eyebrow{display:flex;align-items:center;gap:10px;align-self:flex-start;font-size:20px;font-weight:600;color:${colors.thread};padding:8px 18px;border-radius:999px;border:1.5px solid ${colors.thread}66;background:${colors.thread}14}
        .eyebrow i{width:10px;height:10px;border-radius:50%;background:${colors.thread};box-shadow:0 0 0 5px ${colors.thread}33}
        h1{font-size:${locale === 'bn' ? '56px' : '60px'};line-height:1.12;font-weight:700;letter-spacing:-.01em}
        .tagline{font-size:24px;line-height:1.4;color:${colors.inkMuted};max-width:520px}
        ul{list-style:none;display:flex;flex-wrap:wrap;gap:10px;margin-top:4px}
        li{font-size:18px;font-weight:600;padding:8px 16px;border-radius:12px;background:${colors.surfaceRaised};border:1px solid ${colors.line};color:${colors.primaryStrong}}
        .pass{position:absolute;left:705px;top:118px;width:420px;border-radius:24px;overflow:hidden;background:${colors.surfaceRaised};border:1px solid ${colors.line};transform:rotate(-4deg);box-shadow:0 30px 70px #000a,0 0 0 1px #ffffff10}
        .band{display:flex;justify-content:space-between;padding:14px 24px;font-size:16px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:${colors.surface};background:linear-gradient(90deg,${colors.thread},${colors.accent})}
        .route{display:flex;align-items:center;justify-content:space-between;padding:20px 24px 6px}
        .route b{display:block;font-size:56px;line-height:1;font-weight:800;letter-spacing:.01em}
        .route small{display:block;margin-top:6px;font-size:16px;color:${colors.inkMuted}}
        .route .to{text-align:right}
        .flight{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;margin:0 14px;padding-top:6px;border-top:2px dotted ${colors.line};font-size:14px;color:${colors.inkMuted}}
        .flight svg{margin-top:-22px;background:${colors.surfaceRaised};padding:0 4px}
        .fields{display:grid;grid-template-columns:repeat(3,1fr);gap:12px 16px;padding:14px 24px 18px}
        .fields small{display:block;font-size:13px;color:${colors.inkMuted};text-transform:uppercase;letter-spacing:.08em}
        .fields b{font-size:22px;font-weight:700}
        .fields b.strong{color:${colors.accent}}
        .tear{position:relative;border-top:2px dashed ${colors.line};margin:0 16px}
        .tear::before,.tear::after{content:'';position:absolute;top:-14px;width:26px;height:26px;border-radius:50%;background:${colors.surface}}
        .tear::before{left:-30px}.tear::after{right:-30px}
        .foot{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 24px 20px}
        .foot svg{opacity:.9;width:200px}
        .score{font-size:14px;font-weight:700;padding:6px 12px;border-radius:999px;background:${colors.primary};color:${colors.onPrimary};white-space:nowrap}
        .rule{position:absolute;left:0;right:0;bottom:0;height:8px;background:linear-gradient(90deg,${colors.primary},${colors.thread},${colors.accent})}`;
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
