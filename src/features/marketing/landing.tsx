import Link from 'next/link';

import { AIRPORTS } from '@/config/network';
import type { Locale } from '@/i18n/config';
import { brandName, format, type Dictionary } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';

import { HeroBackdrop } from './hero-backdrop';
import { HeroNetwork } from './hero-network';
import { HeroSearch } from './hero-search';

/** A popular route, so "Preview your seat" lands on flights straight away. */
const PREVIEW_HREF = '/book?from=DAC&to=CXB';

/** 24x24 stroke icons. */
const ICONS = {
  seat: 'M7 4h6a2 2 0 0 1 2 2v7H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM5 13l-1 7M15 13h3a2 2 0 0 1 2 2v5M9 13v4h6',
  view: 'M12 3c4.4 0 8 3.6 8 8v2c0 4.4-3.6 8-8 8s-8-3.6-8-8v-2c0-4.4 3.6-8 8-8ZM8 14c2-3 6-3 8 0',
  pay: 'M3 7h18v10H3ZM3 11h18M7 15h3',
  search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14ZM16 16l4 4',
  window: 'M12 3c4.4 0 8 3.6 8 8v2c0 4.4-3.6 8-8 8s-8-3.6-8-8v-2c0-4.4 3.6-8 8-8ZM12 7v2M8 13h8',
  pass: 'M4 6h16v12H4ZM14 6v12M7 10h4M7 13h3M17 10v4',
} as const;

function Icon({ name, className = '' }: { name: keyof typeof ICONS; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={22}
      height={22}
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

export function Landing({ t, locale }: { t: Dictionary; locale: Locale }) {
  const copy = t.landing;
  const steps = Object.entries(copy.steps) as [keyof typeof copy.steps, { title: string; body: string }][];
  const highlights = Object.entries(copy.highlights) as [
    keyof typeof copy.highlights,
    { title: string; body: string },
  ][];
  const pass = t.seats.pass;

  return (
    <div className="flex flex-col gap-16 md:gap-20">
      {/* Hero: a flight above the clouds, the promise, and the search that starts a booking. */}
      <section className="hero-dark relative isolate flex min-h-[42rem] flex-col justify-end overflow-hidden rounded-card md:min-h-[38rem]">
        <div className="absolute inset-0 -z-10">
          <HeroBackdrop />
        </div>

        <div className="flex flex-col gap-5 p-6 pt-64 md:p-10">
          <div className="flex max-w-xl flex-col gap-4">
            <p className="hero-eyebrow inline-flex w-fit items-center gap-2 rounded-full px-3 py-1 text-small font-semibold motion-safe:animate-rise-in">
              <span aria-hidden="true" className="size-2 rounded-full bg-thread motion-safe:animate-pulse" />
              {copy.eyebrow}
            </p>
            <h1 className="hero-title text-[2.4rem] leading-[1.08] font-bold tracking-tight motion-safe:animate-rise-in md:text-[3.5rem]">
              {copy.headline}
            </h1>
            <p className="hero-lead max-w-lg text-[1.075rem] motion-safe:animate-rise-in">{copy.intro}</p>
            <div className="flex flex-wrap gap-3 motion-safe:animate-rise-in">
              <Link href={PREVIEW_HREF} className="hero-btn hero-btn-ghost">
                {copy.cta}
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
          <HeroSearch />
        </div>
      </section>

      <ul className="-mt-8 grid gap-4 sm:grid-cols-3 md:-mt-12">
        {highlights.map(([key, item]) => (
          <li key={key} className="flex gap-3 rounded-card border border-line bg-surface-raised p-5">
            <Icon name={key} className="shrink-0 text-thread" />
            <span className="flex flex-col gap-1">
              <span className="font-semibold text-ink">{item.title}</span>
              <span className="text-small text-ink-muted">{item.body}</span>
            </span>
          </li>
        ))}
      </ul>

      {/* The network, with a sample boarding pass. */}
      <section
        aria-labelledby="network"
        className="hero-dark relative isolate grid overflow-hidden rounded-card md:grid-cols-[1fr_1.1fr]"
      >
        <div aria-hidden="true" className="hero-grid absolute inset-0 -z-10" />
        <div className="flex flex-col justify-center gap-4 p-7 md:p-10">
          <p className="hero-chip w-fit rounded-full px-3 py-1 text-small font-semibold">
            {format(copy.network, { count: localDigits(AIRPORTS.length, locale) })}
          </p>
          <h2 id="network" className="text-[1.75rem] leading-tight font-bold tracking-tight">
            {copy.networkTitle}
          </h2>
          <p className="text-ink-muted">{copy.networkBody}</p>
          <Link href="/book" className="hero-btn hero-btn-primary w-fit">
            {copy.book}
          </Link>
        </div>

        <div className="relative flex flex-col md:block md:min-h-[32rem]">
          {/* Phones: map, then the pass below it. Wider screens: the pass floats over the map. */}
          <div className="relative h-[24rem] px-4 pt-6 pb-2 md:absolute md:inset-0 md:h-auto md:p-8">
            <HeroNetwork locale={locale} />
          </div>
          {/* A sample boarding pass floating over the map. */}
          <div
            aria-hidden="true"
            className="hero-pass relative mx-auto mb-8 w-64 overflow-hidden rounded-2xl motion-safe:animate-float md:absolute md:bottom-10 md:left-2 md:mx-0 md:mb-0 md:w-60"
          >
            <div className="ticket-band flex items-center justify-between px-4 py-2 text-[0.7rem] font-bold tracking-wider uppercase">
              <span>{brandName(locale)}</span>
              <span>{copy.sample.route}</span>
            </div>
            <div className="flex items-center justify-between px-4 pt-3 text-ink">
              <span className="text-[1.6rem] leading-none font-black">DAC</span>
              <span className="mx-2 h-px flex-1 border-t-2 border-dotted border-line" />
              <span className="text-[1.6rem] leading-none font-black">CXB</span>
            </div>
            <div className="grid grid-cols-3 gap-2 px-4 pt-3 pb-4 text-ink">
              <span>
                <span className="block text-[0.65rem] text-ink-muted">{pass.seat}</span>
                <span className="font-bold text-accent">{localDigits('12A', locale)}</span>
              </span>
              <span>
                <span className="block text-[0.65rem] text-ink-muted">{pass.features.window}</span>
                <span className="font-bold">✓</span>
              </span>
              <span>
                <span className="block text-[0.65rem] text-ink-muted">{pass.group}</span>
                <span className="font-bold">{localDigits(1, locale)}</span>
              </span>
            </div>
            <div className="flex items-center justify-between border-t-2 border-dashed border-line px-4 py-2">
              <span className="hero-barcode h-6 w-28" />
              <span className="rounded-full bg-primary px-2 py-0.5 text-[0.65rem] font-semibold text-on-primary">
                {format(copy.sample.score, { score: localDigits(92, locale) })}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* How it works. */}
      <section aria-labelledby="how" className="flex flex-col gap-8">
        <div className="flex flex-col gap-2">
          <h2 id="how" className="text-[1.75rem] leading-tight font-bold tracking-tight">
            {copy.stepsTitle}
          </h2>
          <p className="text-ink-muted">{copy.stepsIntro}</p>
        </div>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map(([key, step], index) => (
            <li
              key={key}
              className="step-card relative flex flex-col gap-3 rounded-card border border-line bg-surface-raised p-6 motion-safe:animate-rise-in"
              style={{ animationDelay: `${String(0.1 * index)}s` }}
            >
              <span className="flex items-center justify-between">
                <span className="flex size-11 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <Icon name={key} />
                </span>
                <span aria-hidden="true" className="text-[2rem] leading-none font-black text-line">
                  {localDigits(String(index + 1).padStart(2, '0'), locale)}
                </span>
              </span>
              <h3 className="font-semibold">{step.title}</h3>
              <p className="text-small text-ink-muted">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Closing call to action. */}
      <section className="closing-band flex flex-col items-start gap-5 rounded-card p-8 md:flex-row md:items-center md:justify-between md:p-10">
        <div className="flex max-w-xl flex-col gap-2">
          <h2 className="text-title font-bold text-on-primary md:text-[1.6rem]">{copy.closing.title}</h2>
          <p className="text-on-primary/80">{copy.closing.body}</p>
        </div>
        <Link href={PREVIEW_HREF} className="hero-btn hero-btn-primary shrink-0">
          {copy.cta}
          <span aria-hidden="true">→</span>
        </Link>
      </section>
    </div>
  );
}
