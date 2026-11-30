import { AIRPORTS } from '@/config/network';
import { arcPath, MAP_HEIGHT, MAP_WIDTH, OUTLINE_PATH, project } from '@/features/routes/map-geometry';
import type { Locale } from '@/i18n/config';

const HUB = 'DAC';
/** A small airliner pointing along +x, for flights moving along the arcs. */
const PLANE = 'M9 0 4 -1.2 0.5 -6 -1.2 -6 0.6 -1.2 -4 -1.1 -5.6 -3 -6.6 -3 -5.6 0 -6.6 3 -5.6 3 -4 1.1 0.6 1.2 -1.2 6 0.5 6 4 1.2Z';

/**
 * The hero's illustration: the network drawn on a dotted map of Bangladesh, with flights
 * tracing the routes out of Dhaka. Decorative (the routes page has the accessible list), so
 * it is hidden from assistive technology. Flights are hidden when motion is reduced.
 */
export function HeroNetwork({ locale }: { locale: Locale }) {
  const hub = AIRPORTS.find((a) => a.iata === HUB);
  if (!hub) return null;
  const at = (a: { lng: number; lat: number }) => project(a.lng, a.lat);
  const centre = at(hub);
  const spokes = AIRPORTS.filter((a) => a.iata !== HUB).map((a, i) => ({
    airport: a,
    point: at(a),
    // Alternate direction so planes both leave and arrive at the hub.
    path: i % 2 === 0 ? arcPath(centre, at(a)) : arcPath(at(a), centre),
    delay: i * 1.1,
    seconds: 7 + (i % 3) * 1.5,
  }));

  return (
    <svg
      viewBox={`-30 -20 ${String(MAP_WIDTH + 60)} ${String(MAP_HEIGHT + 30)}`}
      className="h-full w-full"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern id="hero-dots" width="9" height="9" patternUnits="userSpaceOnUse">
          <circle cx="4.5" cy="4.5" r="1.3" fill="white" fillOpacity="0.22" />
        </pattern>
        <linearGradient id="hero-land" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="white" stopOpacity="0.1" />
          <stop offset="1" stopColor="white" stopOpacity="0.02" />
        </linearGradient>
        <linearGradient id="hero-route" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="var(--brand-thread)" />
          <stop offset="1" stopColor="white" />
        </linearGradient>
        <radialGradient id="hero-hub-glow">
          <stop offset="0" stopColor="var(--brand-thread)" stopOpacity="0.55" />
          <stop offset="1" stopColor="var(--brand-thread)" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Country: soft fill, dotted texture and a fine border. */}
      <path d={OUTLINE_PATH} fill="url(#hero-land)" />
      <path d={OUTLINE_PATH} fill="url(#hero-dots)" />
      <path d={OUTLINE_PATH} fill="none" stroke="white" strokeOpacity="0.35" strokeWidth="1.2" />

      <circle cx={centre.x} cy={centre.y} r="60" fill="url(#hero-hub-glow)" />

      {/* Routes, then the flights on them. */}
      {spokes.map((s) => (
        <g key={s.airport.iata}>
          <path d={s.path} fill="none" stroke="white" strokeOpacity="0.18" strokeWidth="1.5" />
          <path
            d={s.path}
            fill="none"
            stroke="url(#hero-route)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray="4 7"
            className="motion-safe:animate-route-flow"
          />
        </g>
      ))}
      <g className="motion-reduce:hidden">
        {spokes.map((s) => (
          <path key={s.airport.iata} d={PLANE} fill="white" opacity="0">
            <animateMotion
              dur={`${String(s.seconds)}s`}
              begin={`${String(s.delay)}s`}
              repeatCount="indefinite"
              rotate="auto"
              path={s.path}
              keyPoints="0;1"
              keyTimes="0;1"
              calcMode="spline"
              keySplines="0.45 0 0.55 1"
            />
            <animate
              attributeName="opacity"
              values="0;1;1;0"
              keyTimes="0;0.1;0.85;1"
              dur={`${String(s.seconds)}s`}
              begin={`${String(s.delay)}s`}
              repeatCount="indefinite"
            />
          </path>
        ))}
      </g>

      {/* Airports. */}
      {spokes.map((s) => (
        <g key={s.airport.iata} transform={`translate(${s.point.x.toFixed(1)} ${s.point.y.toFixed(1)})`}>
          <circle r="9" fill="white" fillOpacity="0.25" className="hero-pulse motion-safe:animate-ping-soft" />
          <circle r="4" fill="white" />
          <text x="9" y="-7" className="hero-map-code">
            {s.airport.iata}
          </text>
          <text x="9" y="5" className="hero-map-city">
            {s.airport.city[locale]}
          </text>
        </g>
      ))}
      <g transform={`translate(${centre.x.toFixed(1)} ${centre.y.toFixed(1)})`}>
        <circle r="14" fill="var(--brand-thread)" fillOpacity="0.3" className="hero-pulse motion-safe:animate-ping-soft" />
        <circle r="7" fill="var(--brand-thread)" stroke="white" strokeWidth="2" />
        <text x="13" y="-8" className="hero-map-code hero-map-hub">
          {hub.iata}
        </text>
        <text x="13" y="5" className="hero-map-city">
          {hub.city[locale]}
        </text>
      </g>
    </svg>
  );
}
