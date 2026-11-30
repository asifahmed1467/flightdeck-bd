'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';

import { buttonClass } from '@/components/ui/button-styles';
import type { AircraftType } from '@/contracts/flight';
import type { Seat } from '@/contracts/seat-map';
import type { LiveryId } from '@/config/liveries';
import { skyPalettes, skyPhaseAt } from '@/features/three/sky';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';
import { formatDhakaTime } from '@/lib/time';

import { startHum } from './engine-hum';
import { windowSight } from './window-model';
import { WindowScenery } from './window-scenery';

/** The live view from a window seat: oval window, pull-down shade, optional hum. */
export function WindowView({
  seat,
  aircraftType,
  liveryId,
  depAt,
}: {
  seat: Seat;
  aircraftType: AircraftType;
  liveryId: LiveryId;
  depAt: string;
}) {
  const { t, locale } = useI18n();
  const copy = t.seats.window;
  const sight = windowSight(seat, aircraftType.layout);
  const phase = skyPhaseAt(depAt);
  /** 0 = open, 100 = closed. */
  const [shade, setShade] = useState(0);
  const [humming, setHumming] = useState(false);
  const pane = useRef<HTMLDivElement>(null);
  const stop = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      stop.current?.();
    },
    [],
  );

  function drag(event: PointerEvent) {
    const box = pane.current?.getBoundingClientRect();
    if (!box || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    setShade(Math.round(Math.min(100, Math.max(0, ((event.clientY - box.top) / box.height) * 100))));
  }

  function toggleHum() {
    if (stop.current) {
      stop.current();
      stop.current = null;
    } else {
      try {
        stop.current = startHum(aircraftType.kind).stop;
      } catch {
        return; // No audio on this device.
      }
    }
    setHumming(stop.current !== null);
  }

  const description = [
    format(copy.description, {
      seat: localDigits(seat.seatNo, locale),
      side: t.seats.reasons.sides[seat.side],
      sky: copy.skies[phase],
      time: formatDhakaTime(depAt, locale),
    }),
    sight.propeller ? copy.propeller : sight.wing ? copy.wing : copy.clear,
  ].join(' ');

  return (
    <figure className="flex flex-col items-center gap-3 rounded-card border border-line bg-surface-sunken p-4">
      <h2 className="font-semibold">{copy.title}</h2>
      <div className="w-full max-w-60 rounded-[50%/42%] border-[10px] border-surface-raised bg-line p-2 shadow-lg">
        <div
          ref={pane}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={drag}
          className="relative aspect-3/4 cursor-ns-resize touch-none overflow-hidden rounded-[50%/42%]"
        >
          <span role="img" aria-label={description} className="absolute inset-0">
            <WindowScenery
              sight={sight}
              palette={skyPalettes[phase]}
              kind={aircraftType.kind}
              liveryId={liveryId}
            />
          </span>
          <span
            aria-hidden="true"
            className="kantha-texture absolute inset-x-0 top-0 flex h-full items-end justify-center border-b-4 border-thread pb-2"
            style={{ transform: `translateY(${String(shade - 100)}%)` }}
          />
          {/* The handle stays reachable while the shade is open. */}
          <span
            aria-hidden="true"
            className="absolute left-1/2 h-2 w-14 -translate-x-1/2 rounded-full bg-thread shadow"
            style={{ top: `calc(${String(Math.min(94, Math.max(4, shade - 3)))}%)` }}
          />
        </div>
      </div>
      <label className="flex min-h-11 w-full max-w-60 items-center gap-3 text-small">
        {copy.shade}
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={shade}
          onChange={(event) => {
            setShade(Number(event.target.value));
          }}
          className="min-h-11 flex-1"
        />
      </label>
      <button type="button" aria-pressed={humming} onClick={toggleHum} className={buttonClass('secondary')}>
        {humming ? copy.humOff : copy.humOn}
      </button>
      <figcaption className="text-center text-small text-ink-muted">{description}</figcaption>
    </figure>
  );
}
