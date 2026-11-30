import Link from 'next/link';

import { buttonClass } from '@/components/ui/button-styles';
import { brand } from '@/config/brand';
import { HeroPoster } from '@/features/hero/hero-poster';
import type { SkyPhase } from '@/features/three/sky';
import type { Dictionary } from '@/i18n/dictionary';

/** A popular route, so "Preview your seat" lands on flights straight away. */
const PREVIEW_HREF = '/book?from=DAC&to=CXB';

export function Landing({ t, phase }: { t: Dictionary; phase: SkyPhase }) {
  const copy = t.landing;
  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-6">
        <div aria-hidden="true" className="relative h-64 overflow-hidden rounded-card md:h-96">
          <HeroPoster phase={phase} liveryId={brand.defaultLivery} />
        </div>
        <div className="flex flex-col gap-3">
          <h1 className="text-display font-semibold">{copy.headline}</h1>
          <span aria-hidden="true" className="stitch-line block w-24 text-thread" />
          <p className="max-w-2xl text-ink-muted">{copy.intro}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href={PREVIEW_HREF} className={buttonClass('primary')}>
            {copy.cta}
          </Link>
          <Link href="/book" className={buttonClass('secondary')}>
            {copy.book}
          </Link>
        </div>
      </section>
      <section aria-labelledby="how" className="flex flex-col gap-4">
        <h2 id="how" className="text-title font-semibold">
          {copy.stepsTitle}
        </h2>
        <ol className="grid gap-4 md:grid-cols-2">
          {Object.entries(copy.steps).map(([key, step]) => (
            <li key={key} className="stitch-frame rounded-card border border-line bg-surface-raised p-6">
              <h3 className="font-semibold">{step.title}</h3>
              <p className="text-ink-muted">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
