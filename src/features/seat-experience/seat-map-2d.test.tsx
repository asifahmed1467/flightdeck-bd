// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getAircraftType, layoutSeats } from '@/config/fleet';
import type { AircraftTypeCode } from '@/contracts/common';
import { SeatSchema, type Seat } from '@/contracts/seat-map';
import type { Locale } from '@/i18n/config';
import { bn } from '@/i18n/dictionaries/bn';
import { en } from '@/i18n/dictionaries/en';
import { getDictionary } from '@/i18n/get-dictionary';
import { I18nProvider } from '@/i18n/i18n-provider';

import { SeatMap2D } from './seat-map-2d';

afterEach(cleanup);

function seatsFor(code: AircraftTypeCode, taken: Record<string, Seat['status']> = {}): Seat[] {
  return layoutSeats(getAircraftType(code).layout).map((seat) =>
    SeatSchema.parse({
      ...seat,
      status: taken[seat.seatNo] ?? 'available',
      score: { score: 92, reasons: [] },
      pricePoisha: 899_900,
    }),
  );
}

function Harness({
  code,
  locale = 'en',
  taken,
  max,
  onChange,
}: {
  code: AircraftTypeCode;
  locale?: Locale;
  taken?: Record<string, Seat['status']>;
  max?: number;
  onChange?: (selected: string[]) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  return (
    <I18nProvider locale={locale} t={getDictionary(locale)}>
      <SeatMap2D
        aircraftType={getAircraftType(code)}
        seats={seatsFor(code, taken)}
        selected={selected}
        maxSelected={max}
        onSelectedChange={(next) => {
          setSelected(next);
          onChange?.(next);
        }}
      />
    </I18nProvider>
  );
}

const seatButtons = (root: ParentNode = document) => [
  ...root.querySelectorAll<HTMLButtonElement>('button[data-seat]'),
];
const seat = (no: string) => {
  const button = document.querySelector<HTMLButtonElement>(`button[data-seat="${no}"]`);
  if (!button) throw new Error(`No seat ${no}`);
  return button;
};
const row = (n: number) => {
  const element = document.querySelector<HTMLElement>(`[data-row="${n}"]`);
  if (!element) throw new Error(`No row ${n}`);
  return element;
};
const column = (no: string) => seat(no).closest<HTMLElement>('[role="gridcell"]')?.style.gridColumn;

describe('SeatMap2D capacity', () => {
  it.each([
    ['TP-78', 78],
    ['TP-72', 72],
    ['JET-189', 182],
  ] as const)('%s renders %i seats and says so', (code, count) => {
    render(<Harness code={code} />);
    expect(seatButtons()).toHaveLength(count);
    expect(screen.getByRole('grid').getAttribute('aria-label')).toBe(`Seat map, ${String(count)} seats`);
    expect(screen.getByText(`${String(count)} seats`)).toBeTruthy();
  });

  it('never shows the jet type code number, in either language', () => {
    for (const dictionary of [en, bn]) expect(JSON.stringify(dictionary)).not.toMatch(/189|১৮৯/);
    for (const locale of ['en', 'bn'] as const) {
      const { container } = render(<Harness code="JET-189" locale={locale} />);
      // Text and every attribute (aria-label, data-*, class names).
      expect(container.innerHTML).not.toMatch(/189|১৮৯/);
      cleanup();
    }
  });
});

describe('TP-78 row 20 (partial row)', () => {
  it('renders exactly its two seats, aligned under columns C and D', () => {
    render(<Harness code="TP-78" />);
    expect(seatButtons(row(20)).map((b) => b.dataset['seat'])).toEqual(['20C', '20D']);
    // Still one cell per column, so nothing shifts sideways.
    expect(within(row(20)).getAllByRole('gridcell')).toHaveLength(4);
    expect(within(row(20)).getAllByText('No seat')).toHaveLength(2);
    expect(column('20C')).toBe(column('19C'));
    expect(column('20D')).toBe(column('19D'));
    expect(column('20C')).not.toBe(column('19A'));
  });

  it('selects by click', async () => {
    const onChange = vi.fn();
    render(<Harness code="TP-78" onChange={onChange} />);
    await userEvent.click(seat('20C'));
    expect(onChange).toHaveBeenLastCalledWith(['20C']);
    expect(seat('20C').dataset['status']).toBe('selected');
    expect(seat('20C').closest('[role="gridcell"]')?.getAttribute('aria-selected')).toBe('true');
    await userEvent.click(seat('20C'));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('is reachable and selectable by keyboard', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness code="TP-78" onChange={onChange} />);
    // One tab stop for the whole grid.
    expect(seatButtons().filter((b) => b.tabIndex === 0)).toHaveLength(1);
    await user.tab();
    expect(document.activeElement).toBe(seat('1A'));
    await user.keyboard('{Control>}{End}{/Control}');
    expect(document.activeElement).toBe(seat('20D'));
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(seat('20C'));
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(seat('20C'));
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenLastCalledWith(['20C']);
    await user.keyboard('{ArrowRight} ');
    expect(onChange).toHaveBeenLastCalledWith(['20D']);
  });

  it('moves from a missing column to the nearest seat in row 20', async () => {
    const user = userEvent.setup();
    render(<Harness code="TP-78" />);
    seat('19A').focus();
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(seat('20C'));
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(seat('19C'));
  });
});

describe('labels and states', () => {
  it('labels a seat for screen readers in English', () => {
    render(<Harness code="JET-189" />);
    expect(seat('7F').getAttribute('aria-label')).toBe(
      'Seat 7F, window, Economy Posh, score 92, ৳8,999, available',
    );
  });

  it('labels a seat in Bangla with Bangla numerals', () => {
    render(<Harness code="JET-189" locale="bn" />);
    expect(seat('7F').getAttribute('aria-label')).toBe(
      'আসন ৭F, জানালার পাশে, ইকোনমি পশ, স্কোর ৯২, ৳৮,৯৯৯, খালি',
    );
  });

  it('does not select unavailable seats, explains why, and marks state without colour', async () => {
    const onChange = vi.fn();
    render(<Harness code="TP-72" taken={{ '5A': 'booked', '5B': 'held' }} onChange={onChange} />);
    await userEvent.click(seat('5A'));
    expect(onChange).not.toHaveBeenCalled();
    expect(seat('5A').getAttribute('aria-disabled')).toBe('true');
    expect(seat('5A').getAttribute('aria-label')).toContain('taken');
    expect(seat('5B').getAttribute('aria-label')).toContain('held by another passenger');
    expect(screen.getByRole('status').textContent).toBe('Seat 5A is taken.');
    const icon = (no: string) => seat(no).querySelector('svg')?.getAttribute('data-icon');
    expect([icon('1A'), icon('5C'), icon('12A'), icon('5A'), icon('5B')]).toEqual([
      'POSH',
      'STD',
      'LITE',
      'booked',
      'held',
    ]);
  });

  it('stops at the passenger limit', async () => {
    const onChange = vi.fn();
    render(<Harness code="TP-72" max={2} onChange={onChange} />);
    for (const no of ['2A', '2B', '2C']) await userEvent.click(seat(no));
    expect(onChange).toHaveBeenLastCalledWith(['2A', '2B']);
    expect(screen.getByRole('status').textContent).toContain('up to 2 seats');
  });
});
