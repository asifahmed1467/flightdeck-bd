'use client';

import Link from 'next/link';
import { lazy, Suspense, useCallback, useRef, useState } from 'react';

import { FailurePanel } from '@/components/states/failure-panel';
import { FeatureBoundary } from '@/components/states/feature-boundary';
import { StitchProgress } from '@/components/states/stitch-progress';
import { buttonClass } from '@/components/ui/button-styles';
import { AIRCRAFT_PHOTOS } from '@/config/media';
import type { CabinClass } from '@/contracts/common';
import { FlightDetailSchema, type FlightDetail } from '@/contracts/flight';
import type { PassengerCounts } from '@/contracts/search';
import type { Seat, SeatMapResponse } from '@/contracts/seat-map';
import { useApiQuery } from '@/features/api/use-api-query';
import { QualityProvider, useQuality } from '@/features/three/quality-provider';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';

import { BestSeatPanel } from './best-seat-panel';
import { CabinView } from './cabin3d/cabin-view';
import { FlightHeader } from './flight-header';
import { HoldBar } from './hold-bar';
import type { SeatPreferences } from './preferences';
import { ScoreCard } from './score-card';
import { SeatMap2D } from './seat-map-2d';
import { SeatPassPreview } from './seat-pass-preview';
import { alternativesFor, bestSeats, toggleSeat } from './selection-model';
import { TakenPanel } from './taken-panel';
import { upgradeFor } from './upgrade-model';
import { UpgradeOffer } from './upgrade-offer';
import { heldSeatNos, useHold } from './use-hold';
import { useSeatMap } from './use-seat-map';
import { WindowView } from './window/window-view';

// The trip preview is fetched only when someone asks for it.
const TripPreview = lazy(() => import('./trip/trip-preview'));

export interface SeatExperienceProps {
  flightId: string;
  classCode: CabinClass | null;
  passengers: PassengerCounts;
  /** This page, to come back to after logging in. */
  returnPath: string;
}

export function SeatExperience(props: SeatExperienceProps) {
  return (
    <QualityProvider>
      <Loader {...props} />
    </QualityProvider>
  );
}

function Loader(props: SeatExperienceProps) {
  const { t } = useI18n();
  const map = useSeatMap(props.flightId);
  const detail = useApiQuery(`/api/flights/${encodeURIComponent(props.flightId)}`, FlightDetailSchema);
  const departed = detail.data && ['DEPARTED', 'ARRIVED', 'CANCELLED'].includes(detail.data.status);
  const retry = () => {
    void map.refresh();
    detail.reload();
  };
  const back = (
    <Link href="/book" className="inline-flex min-h-11 items-center font-semibold text-primary underline">
      {t.seats.back}
    </Link>
  );

  if (departed) {
    return (
      <FailurePanel
        failure={{ kind: 'api', code: 'FLIGHT_DEPARTED', requestId: '', issues: [], retryAfterSeconds: null }}
        onRetry={retry}
      >
        {back}
      </FailurePanel>
    );
  }
  if (!map.data) {
    return map.failure ? (
      <FailurePanel failure={map.failure} onRetry={retry}>
        {back}
      </FailurePanel>
    ) : (
      <div className="kantha-texture flex min-h-80 items-center justify-center rounded-card border border-line">
        <StitchProgress label={t.seats.loading} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {back}
      <FlightHeader detail={detail.data} aircraft={map.data} />
      {map.failure ? (
        <p
          role="status"
          className="rounded-control border border-warning bg-surface-raised px-4 py-2 text-small"
        >
          {t.seats.stale}
        </p>
      ) : null}
      <Chooser
        {...props}
        map={map.data}
        detail={detail.data}
        depAt={detail.data?.depAt}
        arrAt={detail.data?.arrAt}
        refresh={map.refresh}
      />
    </div>
  );
}

function Chooser({
  flightId,
  classCode,
  passengers,
  returnPath,
  map,
  detail,
  depAt,
  arrAt,
  refresh,
}: SeatExperienceProps & {
  map: SeatMapResponse;
  detail: FlightDetail | undefined;
  depAt: string | undefined;
  arrAt: string | undefined;
  refresh: () => Promise<void>;
}) {
  const { t, locale } = useI18n();
  const quality = useQuality();
  const { seats, aircraftType } = map;
  const needed = passengers.adults + passengers.children;
  const onChanged = useCallback(() => {
    void refresh();
  }, [refresh]);
  const hold = useHold(flightId, onChanged);
  const mine = heldSeatNos(hold.hold);

  /** Null until the user chooses: the held seats stand in. */
  const [picked, setPicked] = useState<string[] | null>(null);
  const selected = picked ?? mine;
  const [inspected, setInspected] = useState<string | null>(null);
  const [taken, setTaken] = useState<{ seatNos: string[]; suggested: string[] } | null>(null);
  const [choice, setChoice] = useState<'cabin' | 'grid'>('cabin');
  const [introPlayed, setIntroPlayed] = useState(false);
  const [message, setMessage] = useState('');
  const [previewNo, setPreviewNo] = useState<string | null>(null);
  const returnFocus = useRef(false);
  const view = quality.ready && quality.settings ? choice : 'grid';

  // Someone else got a chosen seat (seen in a refresh): take it out and say so.
  const lost = hold.busy
    ? []
    : selected.filter((no) => {
        if (mine.includes(no)) return false;
        const status = seats.find((s) => s.seatNo === no)?.status;
        return status === 'held' || status === 'booked' || status === 'blocked';
      });
  if (lost.length > 0) {
    setPicked(selected.filter((no) => !lost.includes(no)));
    setTaken({ seatNos: lost, suggested: [] });
  }

  const find = (no: string | undefined | null) => seats.find((s) => s.seatNo === no);
  const chosen = selected.flatMap((no) => find(no) ?? []);
  const shown: Seat | undefined = find(inspected) ?? chosen.at(-1);
  // The map as drawn: seats just reported taken look taken before the next refresh.
  const drawn = taken
    ? seats.map((s) =>
        taken.seatNos.includes(s.seatNo) && s.status === 'available' ? { ...s, status: 'held' as const } : s,
      )
    : seats;
  const alternatives = taken ? alternativesFor(drawn, taken.seatNos[0] ?? '', selected, taken.suggested) : [];

  function select(next: string[]) {
    hold.clearFailure();
    setPicked(next);
    const added = next.find((no) => !selected.includes(no));
    if (added) setInspected(added);
  }

  function pickInCabin(seat: Seat) {
    setInspected(seat.seatNo);
    const result = toggleSeat(selected, seat, needed);
    const name = localDigits(seat.seatNo, locale);
    const copy = t.seatMap;
    const messages = {
      chosen: format(copy.chosen, { seat: name }),
      removed: format(copy.removed, { seat: name }),
      unavailable: format(copy.unavailable, { seat: name, status: copy.status[seat.status] }),
      maxReached: format(copy.maxReached, { max: localDigits(needed, locale) }),
    };
    setMessage(messages[result.outcome]);
    if (result.outcome === 'chosen' || result.outcome === 'removed') {
      hold.clearFailure();
      setPicked(result.selected);
    }
    // Once everyone has a seat, step into the one just chosen.
    if (result.outcome === 'chosen' && result.selected.length === needed) setPreviewNo(seat.seatNo);
  }

  function pickBest(prefs: SeatPreferences) {
    const best = bestSeats(seats, {
      count: needed,
      prefs,
      classCode,
      minors: passengers.children + passengers.infants > 0,
    });
    if (!best) {
      setMessage(t.seats.best.none);
      return;
    }
    select(best);
    setInspected(best[0] ?? null);
    setTaken(null);
    setMessage(format(t.seats.best.picked, { seats: best.map((n) => localDigits(n, locale)).join(', ') }));
  }

  /** After a refused hold, show which seats went and what else is good. */
  const failure = hold.failure;
  const [handled, setHandled] = useState(failure);
  if (failure !== handled) {
    setHandled(failure);
    if (failure?.kind === 'api' && failure.seatTaken) {
      const gone = failure.seatTaken.seatNos;
      setPicked(selected.filter((no) => !gone.includes(no)));
      setTaken({ seatNos: gone, suggested: failure.seatTaken.suggestions.map((s) => s.seatNo) });
    }
  }

  /** The preview lasts only while its seat stays chosen. */
  const previewSeat = previewNo && selected.includes(previewNo) ? find(previewNo) : undefined;
  const times = depAt && arrAt ? { depAt, arrAt } : null;

  const minors = passengers.children + passengers.infants > 0;
  const exitWithMinors = minors && chosen.some((s) => s.features.includes('exit'));
  // The upgrade is offered for the seat on show, once it is one of the chosen ones.
  const upgradable = shown && selected.includes(shown.seatNo) && !mine.includes(shown.seatNo) ? shown : null;
  const upgrade = upgradable ? upgradeFor(drawn, upgradable, selected, minors) : null;
  const tab =
    'min-h-11 flex-1 rounded-control px-4 font-semibold text-primary aria-pressed:bg-primary aria-pressed:text-on-primary disabled:text-ink-muted';

  return (
    <div className="flex flex-col gap-4">
      {taken ? (
        <TakenPanel
          seatNos={taken.seatNos}
          alternatives={alternatives}
          onChoose={(seatNo) => {
            setTaken(null);
            const room = selected.length >= needed ? selected.slice(1) : selected;
            select([...room, seatNo]);
          }}
          onClose={() => {
            setTaken(null);
          }}
        />
      ) : null}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-3">
          <div
            role="group"
            aria-label={t.seats.view.label}
            className="flex gap-1 rounded-control border border-line bg-surface-raised p-1"
          >
            <button
              type="button"
              className={tab}
              aria-pressed={!previewSeat && view === 'cabin'}
              disabled={quality.ready && !quality.settings}
              onClick={() => {
                setChoice('cabin');
                setPreviewNo(null);
              }}
            >
              {t.seats.view.cabin}
            </button>
            <button
              type="button"
              className={tab}
              aria-pressed={!previewSeat && view === 'grid'}
              onClick={() => {
                setChoice('grid');
                setPreviewNo(null);
              }}
            >
              {t.seats.view.grid}
            </button>
          </div>
          {quality.ready && !quality.settings ? (
            <p className="text-small text-ink-muted">{t.seats.view.unavailable}</p>
          ) : null}
          {previewSeat && times ? (
            <FeatureBoundary>
              <Suspense fallback={<StitchProgress label={t.seats.trip.loading} className="py-10" />}>
                <TripPreview
                  key={previewSeat.seatNo}
                  seat={previewSeat}
                  aircraftType={aircraftType}
                  liveryId={map.aircraft.liveryId}
                  {...times}
                  seats={drawn}
                  route={detail ? { from: detail.origin.iata, to: detail.destination.iata } : null}
                  minors={minors}
                  selected={selected}
                  onSwitch={
                    mine.includes(previewSeat.seatNo) || hold.busy
                      ? undefined
                      : (better) => {
                          select(selected.map((no) => (no === previewSeat.seatNo ? better : no)));
                          setPreviewNo(better);
                          setInspected(better);
                        }
                  }
                  onClose={() => {
                    returnFocus.current = true;
                    setPreviewNo(null);
                  }}
                />
              </Suspense>
            </FeatureBoundary>
          ) : view === 'cabin' ? (
            <CabinView
              flightId={flightId}
              depAt={depAt}
              aircraftType={aircraftType}
              liveryId={map.aircraft.liveryId}
              seats={drawn}
              selected={selected}
              onPick={pickInCabin}
              focusRow={shown?.row ?? chosen[0]?.row ?? null}
              onStepInside={times ? setPreviewNo : undefined}
              introPlayed={introPlayed}
              onIntroPlayed={() => {
                setIntroPlayed(true);
              }}
            />
          ) : (
            <SeatMap2D
              aircraftType={aircraftType}
              seats={drawn}
              selected={selected}
              onSelectedChange={select}
              maxSelected={needed}
            />
          )}
          {!previewSeat && times && shown && selected.includes(shown.seatNo) ? (
            <button
              type="button"
              ref={(node) => {
                if (node && returnFocus.current) {
                  returnFocus.current = false;
                  node.focus();
                }
              }}
              className={buttonClass('primary')}
              onClick={() => {
                setPreviewNo(shown.seatNo);
              }}
            >
              {format(t.seats.trip.open, { seat: localDigits(shown.seatNo, locale) })}
            </button>
          ) : null}
        </div>

        <aside className="flex flex-col gap-4">
          {chosen.length > 0 ? (
            <SeatPassPreview
              seats={chosen}
              focusNo={shown?.seatNo}
              onFocus={setInspected}
              detail={detail}
            />
          ) : null}
          {upgradable && upgrade && !hold.busy ? (
            <UpgradeOffer
              from={upgradable}
              upgrade={upgrade}
              onAccept={() => {
                const better = upgrade.seat.seatNo;
                select(selected.map((no) => (no === upgradable.seatNo ? better : no)));
                setMessage(format(t.seatMap.chosen, { seat: localDigits(better, locale) }));
              }}
            />
          ) : null}
          <BestSeatPanel onPick={pickBest} disabled={hold.busy} />
          {exitWithMinors ? (
            <p
              role="alert"
              className="rounded-control border border-warning bg-surface-raised px-4 py-2 text-small"
            >
              {t.seats.exitMinors}
            </p>
          ) : null}
          {shown ? (
            <>
              <ScoreCard seat={shown} photo={AIRCRAFT_PHOTOS[aircraftType.code]?.seats?.[shown.classCode]} />
              {shown.features.includes('window') && depAt ? (
                <WindowView
                  key={shown.seatNo}
                  seat={shown}
                  aircraftType={aircraftType}
                  liveryId={map.aircraft.liveryId}
                  depAt={depAt}
                />
              ) : (
                <p className="text-small text-ink-muted">{t.seats.window.pickOne}</p>
              )}
            </>
          ) : (
            <p className="rounded-card border border-dashed border-line p-4 text-ink-muted">
              {t.seats.score.empty}
            </p>
          )}
        </aside>
      </div>

      <HoldBar state={hold} chosen={chosen} needed={needed} returnPath={returnPath} />
      <p role="status" aria-live="polite" className="sr-only">
        {message}
      </p>
    </div>
  );
}
