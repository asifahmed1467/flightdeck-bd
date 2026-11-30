'use client';

import { lazy, Suspense, useCallback, useMemo, useState } from 'react';

import { FailurePanel } from '@/components/states/failure-panel';
import { StatePanel } from '@/components/states/state-panel';
import { StitchProgress } from '@/components/states/stitch-progress';
import { buttonClass } from '@/components/ui/button-styles';
import { brand } from '@/config/brand';
import { seatCapacity, seatCapacityByClass } from '@/config/fleet';
import { getLivery, liveryIds, type LiveryId } from '@/config/liveries';
import { FleetResponseSchema, type AircraftType } from '@/contracts/flight';
import { useApiQuery } from '@/features/api/use-api-query';
import { CabinView } from '@/features/seat-experience/cabin3d/cabin-view';
import { SeatMap2D } from '@/features/seat-experience/seat-map-2d';
import { QualityProvider, useQuality } from '@/features/three/quality-provider';
import { SceneErrorBoundary } from '@/features/three/scene-error-boundary';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';

import { fleetSeats, quietestSeat } from './quiet-seats';

const AircraftScene = lazy(() => import('./aircraft-scene'));

export function FleetExplorer() {
  const { t, locale } = useI18n();
  const copy = t.fleet;
  const query = useApiQuery('/api/fleet', FleetResponseSchema);
  const [index, setIndex] = useState(0);
  const [livery, setLivery] = useState<LiveryId>(brand.defaultLivery);

  if (query.failure) return <FailurePanel failure={query.failure} onRetry={query.reload} />;
  if (!query.data) return <StitchProgress label={copy.loading} className="py-10" />;
  const { types } = query.data;
  const type = types[index] ?? types[0];
  if (!type) return <StatePanel tone="empty" title={copy.empty.title} body={copy.empty.body} />;

  return (
    <QualityProvider>
      <div className="flex flex-col gap-5">
        <div role="group" aria-label={copy.types} className="flex flex-wrap gap-2">
          {types.map((option, i) => (
            <button
              key={option.code}
              type="button"
              aria-pressed={option === type}
              onClick={() => {
                setIndex(i);
              }}
              className={buttonClass(option === type ? 'primary' : 'secondary')}
            >
              {option.name[locale]}
            </button>
          ))}
        </div>
        <p className="text-ink-muted">{type.description[locale]}</p>
        <fieldset className="flex flex-wrap items-center gap-2">
          <legend className="mb-1 font-semibold">{copy.liveries}</legend>
          {liveryIds.map((id) => {
            const option = getLivery(id);
            return (
              <label
                key={id}
                className="flex min-h-11 items-center gap-2 rounded-control border border-line bg-surface-raised px-3 has-checked:border-2 has-checked:border-primary"
              >
                <input
                  type="radio"
                  name="livery"
                  checked={livery === id}
                  onChange={() => {
                    setLivery(id);
                  }}
                />
                <span
                  aria-hidden="true"
                  className="size-4 rounded-full border-4"
                  style={{ background: option.primary, borderColor: option.secondary }}
                />
                {option.name[locale]}
              </label>
            );
          })}
        </fieldset>
        <Viewer key={type.code} type={type} liveryId={livery} />
        <Specs type={type} />
      </div>
    </QualityProvider>
  );
}

function Viewer({ type, liveryId }: { type: AircraftType; liveryId: LiveryId }) {
  const { t, locale } = useI18n();
  const copy = t.fleet;
  const { settings, motion, fallBack, demote } = useQuality();
  const seats = useMemo(() => fleetSeats(type), [type]);
  const [view, setView] = useState<'outside' | 'cutaway'>('outside');
  const [selected, setSelected] = useState<string[]>([]);
  const [asked, setAsked] = useState<string | null>(null);
  const [introPlayed, setIntroPlayed] = useState(false);
  const focusRow = seats.find((s) => s.seatNo === selected[0])?.row ?? null;
  const lost = useCallback(() => {
    fallBack('context-lost');
  }, [fallBack]);
  const slow = useCallback(() => {
    demote('slow');
  }, [demote]);
  const played = useCallback(() => {
    setIntroPlayed(true);
  }, []);
  const answer = seats.find((s) => s.seatNo === asked);

  return (
    <section className="flex flex-col gap-3">
      <div role="group" aria-label={copy.view} className="flex flex-wrap gap-2">
        {(['outside', 'cutaway'] as const).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={view === name}
            onClick={() => {
              setView(name);
            }}
            className={buttonClass(view === name ? 'primary' : 'secondary')}
          >
            {copy[name]}
          </button>
        ))}
        <button
          type="button"
          className={buttonClass('secondary')}
          onClick={() => {
            const seat = quietestSeat(seats);
            if (!seat) return;
            setAsked(seat.seatNo);
            setSelected([seat.seatNo]);
            setView('cutaway');
          }}
        >
          {copy.quiet}
        </button>
      </div>
      <p role="status" className="font-semibold text-primary">
        {answer
          ? format(copy.quietAnswer, {
              seat: localDigits(answer.seatNo, locale),
              row: localDigits(answer.row, locale),
            })
          : ''}
      </p>

      {view === 'outside' ? (
        <figure className="flex flex-col gap-2">
          <div
            role="img"
            aria-label={format(copy.modelLabel, {
              name: type.name[locale],
              livery: getLivery(liveryId).name[locale],
            })}
            className="relative h-72 overflow-hidden rounded-card border border-line bg-surface-sunken md:h-96"
          >
            {settings ? (
              <SceneErrorBoundary
                fallback={<Silhouette liveryId={liveryId} />}
                onError={() => {
                  fallBack('crash');
                }}
              >
                <Suspense
                  fallback={<StitchProgress label={copy.loading} className="h-full justify-center" />}
                >
                  <AircraftScene
                    shape={type.kind}
                    lengthM={type.specs.lengthM}
                    liveryId={liveryId}
                    settings={settings}
                    still={motion === 'reduced'}
                    onContextLost={lost}
                    onSlow={slow}
                  />
                </Suspense>
              </SceneErrorBoundary>
            ) : (
              <Silhouette liveryId={liveryId} />
            )}
          </div>
          {settings ? <figcaption className="text-small text-ink-muted">{copy.orbitHelp}</figcaption> : null}
        </figure>
      ) : settings ? (
        <CabinView
          aircraftType={type}
          liveryId={liveryId}
          seats={seats}
          selected={selected}
          onPick={(seat) => {
            setSelected([seat.seatNo]);
          }}
          focusRow={focusRow}
          introPlayed={introPlayed}
          onIntroPlayed={played}
        />
      ) : (
        <SeatMap2D aircraftType={type} seats={seats} selected={selected} onSelectedChange={setSelected} />
      )}
    </section>
  );
}

/** 2.5D stand-in: an original side view in the livery colours. */
function Silhouette({ liveryId }: { liveryId: LiveryId }) {
  const livery = getLivery(liveryId);
  return (
    <svg viewBox="0 0 320 160" aria-hidden="true" className="size-full p-4">
      <path d="M255 82 L285 30 H305 L295 82Z" fill={livery.primary} />
      <rect x={30} y={70} width={270} height={36} rx={18} fill={livery.body} stroke={livery.primary} />
      <path d="M50 96 H285" stroke={livery.primary} strokeWidth={7} />
      <path d="M50 89 H285" stroke={livery.secondary} strokeWidth={3} strokeDasharray="8 5" />
      <path d="M60 80 H240" stroke={livery.window} strokeWidth={5} strokeDasharray="4 7" />
      <text x={170} y={77} fontSize={8} fontWeight={800} textAnchor="middle" fill={livery.primary}>
        {brand.name.en.toUpperCase()}
      </text>
      <path d="M135 92 L190 92 L215 130 L185 130Z" fill={livery.engine} />
    </svg>
  );
}

function Specs({ type }: { type: AircraftType }) {
  const { t, locale } = useI18n();
  const copy = t.fleet;
  const { specs, layout } = type;
  const unit = (template: string, value: number) => format(template, { value: localDigits(value, locale) });
  const rows = [
    [copy.seats, localDigits(seatCapacity(layout), locale)],
    ...Object.entries(seatCapacityByClass(layout))
      .filter(([, count]) => count > 0)
      .map(([code, count]) => [
        t.seatMap.classes[code as keyof typeof t.seatMap.classes],
        localDigits(count, locale),
      ]),
    [copy.length, unit(copy.metres, specs.lengthM)],
    [copy.wingspan, unit(copy.metres, specs.wingspanM)],
    [copy.speed, unit(copy.kmh, specs.cruiseKmh)],
    [copy.range, unit(copy.km, specs.rangeKm)],
    [copy.engines, localDigits(specs.engines, locale)],
  ] as string[][];
  return (
    <section aria-labelledby="fleet-specs" className="stitch-frame rounded-card bg-surface-raised p-6">
      <h2 id="fleet-specs" className="text-title font-semibold">
        {copy.specs}
      </h2>
      <dl className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-small text-ink-muted">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
