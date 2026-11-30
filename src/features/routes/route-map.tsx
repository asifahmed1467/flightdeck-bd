'use client';

import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';

import { FailurePanel } from '@/components/states/failure-panel';
import { StatePanel } from '@/components/states/state-panel';
import { StitchProgress } from '@/components/states/stitch-progress';
import { buttonClass } from '@/components/ui/button-styles';
import { getAircraftType } from '@/config/fleet';
import { AIRPORTS } from '@/config/network';
import { RoutesResponseSchema, type Route } from '@/contracts/flight';
import { useApiQuery } from '@/features/api/use-api-query';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';

import { arcPath, MAP_HEIGHT, MAP_WIDTH, OUTLINE_PATH, project } from './map-geometry';

const MOTION = '(prefers-reduced-motion: reduce)';

function useStill(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia(MOTION);
      media.addEventListener('change', notify);
      return () => {
        media.removeEventListener('change', notify);
      };
    },
    () => window.matchMedia(MOTION).matches,
    () => true,
  );
}

const spot = (iata: string) => {
  const airport = AIRPORTS.find((a) => a.iata === iata);
  return airport ? project(airport.lng, airport.lat) : { x: 0, y: 0 };
};

export function RouteMap() {
  const { t } = useI18n();
  const copy = t.routeMap;
  const query = useApiQuery('/api/routes', RoutesResponseSchema);
  const [chosen, setChosen] = useState<string | null>(null);

  if (query.failure) return <FailurePanel failure={query.failure} onRetry={query.reload} />;
  if (!query.data) return <StitchProgress label={copy.loading} className="py-10" />;
  const { routes } = query.data;
  const selected = routes.find((r) => r.id === chosen) ?? routes.find((r) => r.id === 'DAC-CXB') ?? routes[0];
  if (!selected) return <StatePanel tone="empty" title={copy.empty.title} body={copy.empty.body} />;
  return <Explorer routes={routes} selected={selected} onSelect={setChosen} />;
}

function Explorer({
  routes,
  selected,
  onSelect,
}: {
  routes: readonly Route[];
  selected: Route;
  onSelect: (id: string) => void;
}) {
  const { t, locale } = useI18n();
  const copy = t.routeMap;
  const still = useStill();
  // One button per destination pair, shown in the selected direction.
  const outbound = selected.origin.iata === 'DAC';
  const choices = routes.filter((r) => (outbound ? r.origin.iata : r.destination.iata) === 'DAC');
  const reverse = `${selected.destination.iata}-${selected.origin.iata}`;
  const path = arcPath(spot(selected.origin.iata), spot(selected.destination.iata));
  const served = new Set(routes.flatMap((r) => [r.origin.iata, r.destination.iata]));

  return (
    <div className="grid gap-5 md:grid-cols-2 md:items-start">
      <svg
        viewBox={`0 0 ${String(MAP_WIDTH)} ${String(MAP_HEIGHT)}`}
        role="img"
        aria-label={`${copy.mapLabel}: ${selected.origin.city[locale]} → ${selected.destination.city[locale]}`}
        className="mx-auto max-h-[70dvh] w-full rounded-card border border-line bg-surface-sunken p-2"
      >
        <path
          d={OUTLINE_PATH}
          className="fill-surface-raised stroke-primary"
          strokeWidth={3}
          strokeLinejoin="round"
        />
        <path
          d={OUTLINE_PATH}
          fill="none"
          className="stroke-thread"
          strokeWidth={1.5}
          strokeDasharray="7 5"
          transform="translate(3 3)"
          opacity={0.7}
        />
        {choices.map((route) => (
          <path
            key={route.id}
            d={arcPath(spot(route.origin.iata), spot(route.destination.iata))}
            fill="none"
            className="stroke-ink-muted"
            strokeWidth={1}
            strokeDasharray="3 5"
          />
        ))}
        <path
          d={path}
          fill="none"
          className="stroke-accent"
          strokeWidth={4}
          strokeDasharray="9 6"
          strokeLinecap="round"
        >
          {still ? null : (
            <animate attributeName="stroke-dashoffset" from="30" to="0" dur="1.2s" repeatCount="indefinite" />
          )}
        </path>
        {AIRPORTS.filter((a) => served.has(a.iata)).map((airport) => {
          const { x, y } = project(airport.lng, airport.lat);
          const active = airport.iata === selected.origin.iata || airport.iata === selected.destination.iata;
          return (
            <g key={airport.iata}>
              <circle cx={x} cy={y} r={active ? 7 : 4} className={active ? 'fill-accent' : 'fill-primary'} />
              <text
                x={
                  airport.iata === 'CXB' || airport.iata === 'CGP' || airport.iata === 'ZYL' ? x - 10 : x + 10
                }
                y={y + 4}
                textAnchor={
                  airport.iata === 'CXB' || airport.iata === 'CGP' || airport.iata === 'ZYL' ? 'end' : 'start'
                }
                className={`fill-ink text-small ${active ? 'font-semibold' : ''}`}
              >
                {airport.city[locale]}
              </text>
            </g>
          );
        })}
        {/* The plane follows the route; it rests at the destination with reduced motion. */}
        <g
          key={selected.id}
          transform={
            still
              ? `translate(${String(spot(selected.destination.iata).x)} ${String(spot(selected.destination.iata).y)})`
              : undefined
          }
        >
          <path d="M12 0 L-8 -8 L-4 0 L-8 8Z" className="fill-ink">
            {still ? null : <animateMotion dur="5s" repeatCount="indefinite" rotate="auto" path={path} />}
          </path>
        </g>
      </svg>

      <div className="flex flex-col gap-4">
        <div role="group" aria-label={copy.choose} className="flex flex-wrap gap-2">
          {choices.map((route) => {
            const city = outbound ? route.destination : route.origin;
            return (
              <button
                key={route.id}
                type="button"
                aria-pressed={route.id === selected.id}
                onClick={() => {
                  onSelect(route.id);
                }}
                className={buttonClass(route.id === selected.id ? 'primary' : 'secondary')}
              >
                {city.city[locale]}
              </button>
            );
          })}
        </div>
        <section
          aria-live="polite"
          className="stitch-frame flex flex-col gap-3 rounded-card bg-surface-raised p-6"
        >
          <h2 className="text-title font-semibold">
            {selected.origin.city[locale]} → {selected.destination.city[locale]}
          </h2>
          <dl className="grid grid-cols-2 gap-3">
            <div>
              <dt className="text-small text-ink-muted">{copy.time}</dt>
              <dd className="font-semibold">
                {format(copy.minutes, { value: localDigits(selected.blockMinutes, locale) })}
              </dd>
            </div>
            <div>
              <dt className="text-small text-ink-muted">{copy.distance}</dt>
              <dd className="font-semibold">
                {format(t.fleet.km, { value: localDigits(selected.distanceKm, locale) })}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-small text-ink-muted">{copy.aircraft}</dt>
              <dd className="font-semibold">{getAircraftType(selected.aircraftTypeCode).name[locale]}</dd>
            </div>
          </dl>
          <h3 className="font-semibold">{copy.sights}</h3>
          <ul className="flex flex-col gap-2">
            {selected.landmarks.map((landmark) => (
              <li key={landmark.id}>
                {format(copy.sight, {
                  name: landmark.name[locale],
                  side: copy.sides[landmark.side],
                  phase: copy.phases[landmark.phase],
                })}
                {landmark.months.length > 0 ? ` (${copy.seasonal})` : ''}
              </li>
            ))}
          </ul>
          <p className="text-small text-ink-muted">{copy.bestEffort}</p>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/book?from=${selected.origin.iata}&to=${selected.destination.iata}`}
              className={buttonClass('primary')}
            >
              {copy.book}
            </Link>
            {routes.some((r) => r.id === reverse) ? (
              <button
                type="button"
                onClick={() => {
                  onSelect(reverse);
                }}
                className={buttonClass('secondary')}
              >
                {copy.reverse}
              </button>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
