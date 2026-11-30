import { describe, expect, it } from 'vitest';

import { AircraftSchema, AircraftTypeSchema } from '@/contracts/flight';

import { AIRCRAFT_TYPES, FLEET, getAircraftType, layoutSeats, seatCapacity, seatCapacityByClass } from '.';

describe('fleet types', () => {
  it('has exactly the three generic types and every one parses against the contract', () => {
    expect(AIRCRAFT_TYPES.map((t) => t.code)).toEqual(['TP-78', 'TP-72', 'JET-189']);
    for (const type of AIRCRAFT_TYPES) expect(() => AircraftTypeSchema.parse(type)).not.toThrow();
  });

  it('computes capacity from the layout: 78, 72 and 182', () => {
    expect(seatCapacity(getAircraftType('TP-78').layout)).toBe(78);
    expect(seatCapacity(getAircraftType('TP-72').layout)).toBe(72);
    expect(seatCapacity(getAircraftType('JET-189').layout)).toBe(182);
  });

  it('matches capacity with the number of expanded seats', () => {
    for (const type of AIRCRAFT_TYPES) {
      const seats = layoutSeats(type.layout);
      expect(seats).toHaveLength(seatCapacity(type.layout));
      expect(new Set(seats.map((s) => s.seatNo)).size).toBe(seats.length);
    }
  });

  it('gives TP-78 a partial row 20 with exactly seats 20C and 20D', () => {
    const row20 = layoutSeats(getAircraftType('TP-78').layout).filter((s) => s.row === 20);
    expect(row20.map((s) => s.seatNo)).toEqual(['20C', '20D']);
    expect(row20.map((s) => s.position)).toEqual(['aisle', 'window']);
  });

  it('keeps the JET-189 cabin split: Business 1-2 (2-2), Posh 3-7, Standard 8-20, Lite 21-31', () => {
    const layout = getAircraftType('JET-189').layout;
    expect(seatCapacityByClass(layout)).toEqual({ BIZ: 8, POSH: 30, STD: 78, LITE: 66 });
    expect(layout.rows[0]?.columns).toEqual(['A', 'C', 'D', 'F']);
    expect(layout.wingRows).toEqual([12, 13, 14, 15, 16, 17, 18, 19, 20]);
    expect(layout.exitRows).toEqual([14, 15]);
  });

  it('turboprops are all economy and have propeller rows; the jet has engine rows', () => {
    for (const code of ['TP-78', 'TP-72'] as const) {
      const layout = getAircraftType(code).layout;
      expect(layout.rows.some((r) => r.classCode === 'BIZ')).toBe(false);
      expect(layout.propRows.length).toBeGreaterThan(0);
      expect(layout.engineRows).toEqual([]);
    }
    expect(getAircraftType('TP-78').layout.propRows).toEqual([5, 6, 7]);
    const jet = getAircraftType('JET-189').layout;
    expect(jet.propRows).toEqual([]);
    expect(jet.engineRows.length).toBeGreaterThan(0);
  });

  it('derives position, side and features', () => {
    const jet = layoutSeats(getAircraftType('JET-189').layout);
    const seat = (no: string) => jet.find((s) => s.seatNo === no);
    expect(seat('7A')).toMatchObject({ position: 'window', side: 'left', classCode: 'POSH' });
    expect(seat('7B')?.position).toBe('middle');
    expect(seat('7C')?.position).toBe('aisle');
    expect(seat('7D')).toMatchObject({ position: 'aisle', side: 'right' });
    expect(seat('7F')).toMatchObject({ position: 'window', side: 'right' });
    expect(seat('1C')?.position).toBe('aisle');
    expect(seat('14A')?.features).toEqual(expect.arrayContaining(['exit', 'wing', 'engine']));
    expect(seat('14B')?.features).not.toContain('wing');
    expect(seat('13A')?.features).toContain('limitedRecline');
    expect(seat('31F')?.features).toEqual(expect.arrayContaining(['nearLavatory', 'limitedRecline']));
    const tp = layoutSeats(getAircraftType('TP-78').layout);
    expect(tp.find((s) => s.seatNo === '6A')?.features).toEqual(
      expect.arrayContaining(['propeller', 'wing']),
    );
  });

  it('never exposes a display string containing "189"', () => {
    for (const type of AIRCRAFT_TYPES) {
      expect(JSON.stringify([type.name, type.description])).not.toContain('189');
    }
    for (const a of FLEET) expect(JSON.stringify([a.tail, a.typeName])).not.toContain('189');
  });

  it('has fleet tails that parse, with a livery each, and covers every type', () => {
    for (const a of FLEET) expect(() => AircraftSchema.parse(a)).not.toThrow();
    for (const type of AIRCRAFT_TYPES) expect(FLEET.some((a) => a.typeCode === type.code)).toBe(true);
  });
});
