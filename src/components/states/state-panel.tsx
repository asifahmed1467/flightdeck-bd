import type { ReactNode } from 'react';

export type StateTone = 'info' | 'empty' | 'error' | 'offline';

/** Small original motifs (kantha-style stitched shapes), one per tone. */
function Motif({ tone }: { tone: StateTone }) {
  const common = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeDasharray: '5 4',
  };
  return (
    <svg viewBox="0 0 64 64" width={64} height={64} aria-hidden="true" focusable="false">
      {tone === 'error' ? (
        <>
          <path d="M32 8 58 54H6Z" {...common} className="text-danger" />
          <path
            d="M32 26v12 M32 45v1"
            fill="none"
            stroke="currentColor"
            strokeWidth={3}
            strokeLinecap="round"
            className="text-danger"
          />
        </>
      ) : tone === 'offline' ? (
        <>
          <path
            d="M10 26a32 32 0 0 1 44 0 M18 34a20 20 0 0 1 28 0 M26 42a8 8 0 0 1 12 0"
            {...common}
            className="text-warning"
          />
          <path
            d="M12 12l40 40"
            fill="none"
            stroke="currentColor"
            strokeWidth={3}
            strokeLinecap="round"
            className="text-warning"
          />
        </>
      ) : (
        <>
          {/* Lotus-like kantha motif: a stitched petal ring around a centre. */}
          <circle cx={32} cy={32} r={22} {...common} className="text-thread" />
          <path
            d="M32 14c6 6 6 12 0 18-6-6-6-12 0-18Z M32 50c6-6 6-12 0-18-6 6-6 12 0 18Z M14 32c6-6 12-6 18 0-6 6-12 6-18 0Z M50 32c-6-6-12-6-18 0 6 6 12 6 18 0Z"
            {...common}
            className="text-primary"
          />
          <circle
            cx={32}
            cy={32}
            r={2.5}
            fill="currentColor"
            className={tone === 'empty' ? 'text-ink-muted' : 'text-accent'}
          />
        </>
      )}
    </svg>
  );
}

/**
 * Designed state used for empty, placeholder, error and offline screens.
 * `headingLevel` lets pages keep a correct heading outline.
 */
export function StatePanel({
  tone,
  title,
  body,
  children,
  headingLevel = 2,
}: {
  tone: StateTone;
  title: string;
  body: string;
  children?: ReactNode;
  headingLevel?: 1 | 2;
}) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <section className="stitch-frame rounded-card border border-line bg-surface-raised px-6 py-10 text-center sm:px-10">
      <div className="mx-auto flex max-w-md flex-col items-center gap-4">
        <Motif tone={tone} />
        <Heading className="text-title font-semibold text-ink">{title}</Heading>
        <p className="text-ink-muted">{body}</p>
        {children ? <div className="mt-2 flex flex-wrap justify-center gap-3">{children}</div> : null}
      </div>
    </section>
  );
}
