import { JET_PATH } from '@/features/brand-art/mark';

/** Cloud positions: [top %, width px, seconds to cross, head start in seconds]. */
const CLOUDS = [
  [14, 54, 3.4, 0.4],
  [62, 78, 2.6, 1.7],
  [38, 36, 4.6, 3.1],
  [74, 44, 3.9, 0.9],
] as const;

/** Speed lines behind the wings: [top %, length px, delay in seconds]. */
const STREAKS = [
  [34, 38, 0],
  [50, 56, 0.35],
  [66, 30, 0.7],
] as const;

/**
 * The loading scene: an airliner cruising through drifting cloud above its route.
 * With reduced motion everything stays still; the label still announces.
 * (Named for the running stitch it replaced, which still marks the route.)
 */
export function StitchProgress({ label, className = '' }: { label: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={`flex flex-col items-center gap-3 ${className}`}>
      <span aria-hidden="true" className="flight-loader">
        <span className="flight-sun" />
        {CLOUDS.map(([top, width, seconds, start]) => (
          <span
            key={top}
            className="flight-cloud"
            style={{
              top: `${String(top)}%`,
              width,
              height: width * 0.36,
              animationDuration: `${String(seconds)}s`,
              animationDelay: `-${String(start)}s`,
            }}
          />
        ))}
        {STREAKS.map(([top, length, delay]) => (
          <span
            key={top}
            className="flight-streak"
            style={{ top: `${String(top)}%`, width: length, animationDelay: `${String(delay)}s` }}
          />
        ))}
        <span className="flight-plane">
          <svg viewBox="-13 -13 26 26" width={60} height={60}>
            <g transform="rotate(90)">
              <path d={JET_PATH} fill="currentColor" />
            </g>
          </svg>
        </span>
        <span className="stitch-line animate-stitch-run flight-route" />
      </span>
      <span className="text-small font-semibold text-ink-muted">{label}</span>
    </div>
  );
}
