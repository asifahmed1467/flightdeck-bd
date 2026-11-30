import Link from 'next/link';

import { buttonClass } from '@/components/ui/button-styles';
import { brand } from '@/config/brand';
import { HeroPoster } from '@/features/hero/hero-poster';
import type { SkyPhase } from '@/features/three/sky';
import type { Dictionary } from '@/i18n/dictionary';

/** A popular route, so "Preview your seat" lands on flights straight away. */
const PREVIEW_HREF = '/book?from=DAC&to=CXB';
/** The route arc across the hero, in the SVG's 1000x400 box. */
const ROUTE = 'M40 330 C 260 120, 620 60, 960 140';

export function Landing({ t, phase }: { t: Dictionary; phase: SkyPhase }) {
  const copy = t.landing;
  return (
    <div className="flex flex-col gap-10">
      <section className="hero-frame relative flex min-h-[34rem] flex-col justify-end overflow-hidden rounded-card md:min-h-[38rem]">
        <div aria-hidden="true" className="absolute inset-0">
          <HeroPoster phase={phase} liveryId={brand.defaultLivery} />
          {/* A route drawn across the sky with a flight tracing it. */}
          <svg
            viewBox="0 0 1000 400"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
            fill="none"
          >
            <path
              d={ROUTE}
              stroke="white"
              strokeOpacity={0.7}
              strokeWidth={2}
              strokeDasharray="8 10"
              className="motion-safe:animate-route-draw"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d={ROUTE}
              pathLength={1000}
              stroke="white"
              strokeWidth={4}
              strokeLinecap="round"
              strokeDasharray="60 1000"
              strokeDashoffset={60}
              className="hero-comet motion-safe:animate-route-comet"
            />
          </svg>
          <div className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-ink/55 to-transparent" />
        </div>
        <div className="relative m-3 flex flex-col gap-4 rounded-card border border-surface-raised/60 bg-surface-raised/75 p-6 shadow-2xl backdrop-blur-md motion-safe:animate-rise-in md:m-6 md:max-w-xl md:p-8">
          <h1 className="text-display font-semibold">{copy.headline}</h1>
          <span aria-hidden="true" className="stitch-line animate-stitch-run block w-24 text-thread" />
          <p className="text-ink-muted">{copy.intro}</p>
          <div className="flex flex-wrap gap-3">
            <Link href={PREVIEW_HREF} className={`${buttonClass('primary')} hero-cta`}>
              {copy.cta}
            </Link>
            <Link href="/book" className={buttonClass('secondary')}>
              {copy.book}
            </Link>
          </div>
        </div>
      </section>
      <section aria-labelledby="how" className="flex flex-col gap-4">
        <h2 id="how" className="text-title font-semibold">
          {copy.stepsTitle}
        </h2>
        <ol className="grid gap-4 md:grid-cols-2">
          {Object.entries(copy.steps).map(([key, step]) => (
            <li
              key={key}
              className="stitch-frame rounded-card border border-line bg-surface-raised p-6 motion-safe:animate-rise-in"
              style={{ animationDelay: `${String(0.15 * Object.keys(copy.steps).indexOf(key))}s` }}
            >
              <h3 className="font-semibold">{step.title}</h3>
              <p className="text-ink-muted">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
