'use client';

import { useId, useRef, useState, type KeyboardEvent } from 'react';

import { seatCapacity } from '@/config/fleet';
import type { AircraftType } from '@/contracts/flight';
import type { Seat } from '@/contracts/seat-map';
import { format } from '@/i18n/dictionary';
import { useI18n } from '@/i18n/i18n-provider';

import { gridRows, gridTracks, nextFocus } from './grid-model';
import { localDigits, seatLabel, type DisplayStatus } from './seat-label';
import { SeatLegend } from './seat-legend';
import { classStyles, SeatIcon, statusStyles } from './seat-visuals';

export interface SeatMap2DProps {
  aircraftType: AircraftType;
  seats: readonly Seat[];
  /** Controlled selection: seat numbers. */
  selected: readonly string[];
  onSelectedChange: (selected: string[]) => void;
  /** With 1, choosing another seat replaces the current one. */
  maxSelected?: number;
}

const selectable = (seat: Seat) => seat.status === 'available' || seat.status === 'heldByMe';

/**
 * The accessible 2D seat map: an ARIA grid with one tab stop, arrow-key
 * movement and a spoken label for every seat. Unavailable seats stay
 * focusable so everyone can explore the cabin.
 */
export function SeatMap2D({
  aircraftType,
  seats,
  selected,
  onSelectedChange,
  maxSelected = 1,
}: SeatMap2DProps) {
  const { t, locale } = useI18n();
  const copy = t.seatMap;
  const helpId = useId();
  const { layout } = aircraftType;
  const rows = gridRows(layout, seats);
  const tracks = gridTracks(layout);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const [focused, setFocused] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const tabStop = focused ?? selected[0] ?? seats[0]?.seatNo;
  const count = localDigits(seatCapacity(layout), locale);
  const classCodes = [...new Set(layout.rows.map((row) => row.classCode))];

  function choose(seat: Seat) {
    const name = localDigits(seat.seatNo, locale);
    if (selected.includes(seat.seatNo)) {
      onSelectedChange(selected.filter((no) => no !== seat.seatNo));
      setMessage(format(copy.removed, { seat: name }));
    } else if (!selectable(seat)) {
      setMessage(format(copy.unavailable, { seat: name, status: copy.status[seat.status] }));
    } else if (maxSelected > 1 && selected.length >= maxSelected) {
      setMessage(format(copy.maxReached, { max: localDigits(maxSelected, locale) }));
    } else {
      onSelectedChange(maxSelected === 1 ? [seat.seatNo] : [...selected, seat.seatNo]);
      setMessage(format(copy.chosen, { seat: name }));
    }
  }

  function onKeyDown(event: KeyboardEvent, seatNo: string) {
    const next = nextFocus(rows, seatNo, event.key, event.ctrlKey || event.metaKey);
    if (next === null) return;
    event.preventDefault();
    buttons.current.get(next)?.focus();
  }

  const rowStyle = { display: 'grid', gridTemplateColumns: tracks.template, columnGap: 2 } as const;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-small font-semibold">{format(copy.capacity, { count })}</p>
      <SeatLegend classCodes={classCodes} />
      <p id={helpId} className="text-small text-ink-muted">
        {copy.keyboardHelp}
      </p>

      <div className="max-w-full overflow-x-auto rounded-card border border-line bg-surface-raised py-4">
        <p className="pb-2 text-center text-small text-ink-muted">{copy.front}</p>
        <div
          role="grid"
          aria-label={format(copy.gridLabel, { count })}
          aria-describedby={helpId}
          aria-multiselectable={maxSelected > 1}
          className="mx-auto flex w-max flex-col gap-1 px-1"
        >
          <div role="row" style={rowStyle}>
            <span role="columnheader" aria-label={copy.columnRow} style={{ gridColumn: 1 }} />
            {layout.columns.map((letter, i) => (
              <span
                key={letter}
                role="columnheader"
                className="text-center text-small font-semibold text-ink-muted"
                style={{ gridColumn: tracks.column[i] }}
              >
                {letter}
              </span>
            ))}
          </div>

          {rows.map((row, index) => (
            <div key={row.row} role="rowgroup" className="flex flex-col gap-1">
              {rows[index - 1]?.classCode !== row.classCode ? (
                <div role="row">
                  <div
                    role="gridcell"
                    aria-colspan={layout.columns.length + 1}
                    className="pt-2 text-center text-small font-semibold text-primary"
                  >
                    {copy.classes[row.classCode]}
                  </div>
                </div>
              ) : null}
              <div role="row" data-row={row.row} style={rowStyle}>
                <span
                  role="rowheader"
                  className="flex flex-col items-center justify-center text-small text-ink-muted"
                  style={{ gridColumn: 1 }}
                >
                  {localDigits(row.row, locale)}
                  {layout.exitRows.includes(row.row) ? (
                    <>
                      <span className="sr-only">{copy.exitRow}</span>
                      <span aria-hidden="true" className="h-1 w-4 rounded-full bg-accent" />
                    </>
                  ) : null}
                </span>
                {row.cells.map((seat, i) => {
                  const place = { gridColumn: tracks.column[i], gridRow: 1 };
                  if (!seat) {
                    return (
                      <span key={layout.columns[i]} role="gridcell" style={place}>
                        <span className="sr-only">{copy.noSeat}</span>
                      </span>
                    );
                  }
                  const isSelected = selected.includes(seat.seatNo);
                  const status: DisplayStatus = isSelected ? 'selected' : seat.status;
                  const look = classStyles[seat.classCode];
                  return (
                    <span key={seat.seatNo} role="gridcell" aria-selected={isSelected} style={place}>
                      <button
                        type="button"
                        ref={(node) => {
                          if (node) buttons.current.set(seat.seatNo, node);
                          else buttons.current.delete(seat.seatNo);
                        }}
                        data-seat={seat.seatNo}
                        data-status={status}
                        aria-label={seatLabel(seat, status, t, locale)}
                        aria-disabled={!isSelected && !selectable(seat) ? true : undefined}
                        tabIndex={seat.seatNo === tabStop ? 0 : -1}
                        onFocus={() => {
                          setFocused(seat.seatNo);
                        }}
                        onKeyDown={(event) => {
                          onKeyDown(event, seat.seatNo);
                        }}
                        onClick={() => {
                          choose(seat);
                        }}
                        className={`flex h-12 w-full flex-col items-center justify-center rounded-t-xl rounded-b-md border-2 text-small leading-none font-semibold aria-disabled:cursor-not-allowed ${look.border} ${statusStyles[status]}`}
                        style={status === 'available' ? look.pattern : undefined}
                      >
                        <SeatIcon classCode={seat.classCode} status={status} />
                        <span aria-hidden="true">{localDigits(seat.seatNo, locale)}</span>
                      </button>
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {message}
      </p>
    </div>
  );
}
