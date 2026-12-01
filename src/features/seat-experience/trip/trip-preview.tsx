'use client';

import { lazy, Suspense, useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';

import { StitchProgress } from '@/components/states/stitch-progress';
import { buttonClass } from '@/components/ui/button-styles';
import type { LiveryId } from '@/config/liveries';
import { AIRCRAFT_PHOTOS } from '@/config/media';
import type { AircraftType } from '@/contracts/flight';
import type { Seat } from '@/contracts/seat-map';
import { useQuality } from '@/features/three/quality-provider';
import { SceneErrorBoundary } from '@/features/three/scene-error-boundary';
import { skyPalettes, skyPhaseAt } from '@/features/three/sky';
import { brandName, format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';
import { formatDhakaTime } from '@/lib/time';

import { MediaPhoto } from '../media-photo';
import { reasonText } from '../reason-text';
import { startHum, type Hum } from '../window/engine-hum';
import { windowSight } from '../window/window-model';

import { interiorFor } from './interior-model';
import { humLevel, journey, type Stage } from './journey';
import { SeatHud } from './seat-hud';
import { SeatIllustration } from './seat-illustration';
import type { Look } from './trip-scene';

const TripScene = lazy(() => import('./trip-scene'));

const STAGE_MS = 6000;
const clamp = (n: number, limit: number) => Math.min(limit, Math.max(-limit, n));

export interface TripPreviewProps {
  seat: Seat;
  aircraftType: AircraftType;
  liveryId: LiveryId;
  depAt: string;
  arrAt: string;
  onClose: () => void;
  /** The seat map, for the other cabins on offer. */
  seats: readonly Seat[];
  selected: readonly string[];
  minors: boolean;
  route: { from: string; to: string } | null;
  /** Move to another seat from inside; absent once the seat is held. */
  onSwitch?: ((seatNo: string) => void) | undefined;
}

/** "Your trip from 12A": the view from the seat through the five moments of the flight. */
export default function TripPreview({
  seat,
  aircraftType,
  liveryId,
  depAt,
  arrAt,
  onClose,
  seats,
  selected,
  minors,
  route,
  onSwitch,
}: TripPreviewProps) {
  const { t, locale } = useI18n();
  const copy = t.seats.trip;
  const { settings, motion, fallBack } = useQuality();
  const still = motion === 'reduced';
  const stages = journey(depAt, arrAt);
  // Open above the clouds: the view people come to see.
  const [stage, setStage] = useState<Stage>('cruise');
  const [playing, setPlaying] = useState(false);
  const [humming, setHumming] = useState(false);
  const [painted, setPainted] = useState(false);
  const hum = useRef<Hum | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const now = stages.find((s) => s.stage === stage)?.at ?? depAt;
  const phase = skyPhaseAt(now);
  const palette = skyPalettes[phase];
  const { layout } = aircraftType;
  const wing = layout.wingRows.includes(seat.row);
  const propeller = layout.propRows.includes(seat.row);
  const sight = { ...windowSight(seat, layout), wing: wing || propeller, propeller };
  const sunReason = seat.score.reasons.find((r) => r.factor === 'sun');
  const named = sunReason?.params['sunSide'];
  /** From the Seat Score only; null when it says nothing about the sun. */
  const knownSun = named === 'left' || named === 'right' ? named : sight.sunInView ? seat.side : null;
  // The light still needs a direction: away from this seat when it is not in the sun.
  const sunSide = knownSun ?? (seat.side === 'left' ? 'right' : 'left');
  const { pitchInches } = interiorFor(layout, seat);

  // Window seats start turned towards the window; others look ahead.
  const towards = seat.side === 'left' ? 1 : -1;
  const windowYaw = towards * (seat.features.includes('window') ? 0.62 : 0.4);
  // A suite opens facing its screen; a window seat turns a little to the view.
  const startYaw =
    seat.classCode === 'BIZ' ? towards * 0.06 : seat.features.includes('window') ? windowYaw * 0.65 : 0;
  const look = useRef<Look>({ yaw: startYaw, pitch: -0.16, close: false });
  const [lookKey, setLookKey] = useState('start');
  /** Leaning in to the window. */
  const [close, setClose] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null);

  function turn(yaw: number, pitch: number, atWindow = false) {
    look.current = { yaw: clamp(yaw, 1.9), pitch: clamp(pitch, 0.6), close: atWindow };
    setClose(atWindow);
    setLookKey(`${look.current.yaw.toFixed(2)}:${look.current.pitch.toFixed(2)}:${String(atWindow)}`);
  }
  function move(event: PointerEvent) {
    const from = drag.current;
    if (!from) return;
    drag.current = { x: event.clientX, y: event.clientY };
    // The scene is grabbed and pulled.
    turn(
      look.current.yaw + (event.clientX - from.x) / 220,
      look.current.pitch + (event.clientY - from.y) / 300,
      look.current.close,
    );
  }
  const release = () => {
    drag.current = null;
  };

  useEffect(() => {
    heading.current?.focus();
    return () => {
      hum.current?.stop();
    };
  }, []);

  const level = humLevel(seat, layout.engineRows, stage);
  useEffect(() => {
    hum.current?.setLevel(level);
  }, [level]);

  const order = stages.findIndex((s) => s.stage === stage);
  const following = stages[order + 1]?.stage;
  useEffect(() => {
    if (!playing || !following) return;
    const timer = setTimeout(() => {
      setStage(following);
    }, STAGE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [playing, following]);

  function toggleSound() {
    if (hum.current) {
      hum.current.stop();
      hum.current = null;
    } else {
      try {
        hum.current = startHum(aircraftType.kind, level);
      } catch {
        return; // No audio on this device.
      }
    }
    setHumming(hum.current !== null);
  }

  const onReady = useCallback(() => {
    setPainted(true);
  }, []);
  const onContextLost = useCallback(() => {
    fallBack('context-lost');
  }, [fallBack]);

  const seatName = localDigits(seat.seatNo, locale);
  const landmarks = seat.score.reasons.filter((r) => r.factor === 'landmark');
  let sunLine: string | null = null;
  if (palette.stars) sunLine = copy.night;
  else if (knownSun) sunLine = format(copy.sun, { side: t.seats.reasons.sides[knownSun] });
  const details = [
    format(copy.stageText[stage], {
      time: formatDhakaTime(now, locale),
      sky: t.seats.window.skies[phase],
    }),
    ...(sunLine ? [sunLine] : []),
    propeller ? t.seats.window.propeller : wing ? t.seats.window.wing : t.seats.window.clear,
    format(copy.legroom, { inches: localDigits(pitchInches, locale) }),
  ];
  const photos = AIRCRAFT_PHOTOS[aircraftType.code];
  const illustration = (
    <SeatIllustration
      seat={seat}
      aircraftType={aircraftType}
      liveryId={liveryId}
      sight={sight}
      palette={palette}
      stage={stage}
      pitchInches={pitchInches}
    />
  );
  const small = `${buttonClass('secondary')} text-small`;

  return (
    <section aria-labelledby="trip-title" data-testid="trip-preview" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="trip-title" ref={heading} tabIndex={-1} className="text-title font-semibold">
          {format(copy.title, { seat: seatName })}
        </h2>
        <button type="button" onClick={onClose} className={small}>
          {copy.close}
        </button>
      </div>

      <div className="relative">
      <div
        role="img"
        aria-label={details.join(' ')}
        onPointerDown={(event) => {
          if (!settings) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        className={`relative h-[68dvh] min-h-96 overflow-hidden rounded-card border border-line bg-surface-sunken select-none ${settings ? 'cursor-grab touch-none' : ''}`}
      >
        {settings ? (
          <>
            <div
              className={`absolute inset-0 transition-opacity duration-500 ${painted ? 'opacity-100' : 'opacity-0'}`}
            >
              <SceneErrorBoundary
                fallback={illustration}
                onError={() => {
                  fallBack('crash');
                }}
              >
                <Suspense fallback={null}>
                  <TripScene
                    aircraftType={aircraftType}
                    liveryId={liveryId}
                    seat={seat}
                    sight={sight}
                    screen={{
                      brandName: brandName(locale),
                      seat: seatName,
                      from: route?.from ?? '',
                      to: route?.to ?? '',
                    }}
                    stage={stage}
                    palette={palette}
                    sunSide={sunSide}
                    settings={settings}
                    still={still}
                    look={look}
                    lookKey={lookKey}
                    onReady={onReady}
                    onContextLost={onContextLost}
                  />
                </Suspense>
              </SceneErrorBoundary>
            </div>
            {painted ? null : (
              <div className="absolute inset-0 flex items-center justify-center">
                <StitchProgress label={copy.loading} />
              </div>
            )}
          </>
        ) : (
          illustration
        )}
      </div>
        <SeatHud
          seat={seat}
          seats={seats}
          selected={selected}
          minors={minors}
          pitchInches={pitchInches}
          onSwitch={onSwitch}
          onClose={onClose}
        />
      </div>

      {settings ? (
        <div role="group" aria-label={copy.look.label} className="flex flex-wrap justify-center gap-2">
          {(
            [
              ['left', 0.9],
              ['ahead', 0],
              ['right', -0.9],
            ] as const
          ).map(([name, yaw]) => (
            <button
              key={name}
              type="button"
              className={small}
              onClick={() => {
                turn(yaw, -0.16);
              }}
            >
              {copy.look[name]}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={close}
            className={small}
            onClick={() => {
              turn(towards * (Math.PI / 2), 0, true);
            }}
          >
            {copy.look.window}
          </button>
        </div>
      ) : null}
      {settings ? <p className="text-small text-ink-muted">{copy.help}</p> : null}

      <ol aria-label={copy.timeline} className="grid grid-cols-5 gap-1">
        {stages.map((entry) => (
          <li key={entry.stage} className="flex">
            <button
              type="button"
              aria-current={entry.stage === stage ? 'step' : undefined}
              onClick={() => {
                setPlaying(false);
                setStage(entry.stage);
              }}
              className="flex min-h-14 w-full flex-col items-center justify-center rounded-control border-b-4 border-line px-0.5 text-small aria-[current=step]:border-accent aria-[current=step]:bg-surface-raised aria-[current=step]:font-semibold"
            >
              <span className="wrap-anywhere">{copy.stages[entry.stage]}</span>
              <span className="text-ink-muted">{formatDhakaTime(entry.at, locale)}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={buttonClass('primary')}
          onClick={() => {
            if (!playing && !following) setStage('taxi');
            setPlaying(!playing || !following);
          }}
        >
          {playing && following ? copy.pause : copy.play}
        </button>
        <button
          type="button"
          aria-pressed={humming}
          onClick={toggleSound}
          className={buttonClass('secondary')}
        >
          {humming ? t.seats.window.humOff : t.seats.window.humOn}
        </button>
        <a href="#seat-score" className={buttonClass('secondary')}>
          {copy.score}
        </a>
      </div>

      <div
        aria-live="polite"
        className="flex flex-col gap-1 rounded-card border border-line bg-surface-raised p-4"
      >
        {details.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {stage === 'cruise' && landmarks.length > 0 ? (
          <ul className="list-disc pl-5">
            {landmarks.map((reason, i) => (
              <li key={i}>{reasonText(reason, t.seats.reasons, locale)}</li>
            ))}
          </ul>
        ) : null}
        <p className="text-small text-ink-muted">{t.seats.score.bestEffort}</p>
      </div>
      <MediaPhoto photo={photos?.plane} />
      <MediaPhoto photo={photos?.seats?.[seat.classCode]} />
    </section>
  );
}
