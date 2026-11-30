/** Demo fleet: physical aircraft (tails) with their livery. Registrations are fictional. */
import type { AircraftTypeCode, LiveryId } from '@/contracts/common';
import type { Aircraft } from '@/contracts/flight';

import { getAircraftType } from './types';

const tails: ReadonlyArray<{ tail: string; typeCode: AircraftTypeCode; liveryId: LiveryId }> = [
  { tail: 'S2-NJA', typeCode: 'JET-189', liveryId: 'nokshi-lotus' },
  { tail: 'S2-NJB', typeCode: 'JET-189', liveryId: 'nokshi-river' },
  { tail: 'S2-NJC', typeCode: 'JET-189', liveryId: 'nokshi-sunrise' },
  { tail: 'S2-NTA', typeCode: 'TP-78', liveryId: 'nokshi-river' },
  { tail: 'S2-NTB', typeCode: 'TP-78', liveryId: 'nokshi-lotus' },
  { tail: 'S2-NTC', typeCode: 'TP-78', liveryId: 'nokshi-sunrise' },
  { tail: 'S2-NRA', typeCode: 'TP-72', liveryId: 'nokshi-sunrise' },
  { tail: 'S2-NRB', typeCode: 'TP-72', liveryId: 'nokshi-river' },
  { tail: 'S2-NRC', typeCode: 'TP-72', liveryId: 'nokshi-lotus' },
];

export const FLEET: readonly Aircraft[] = tails.map((t) => ({
  ...t,
  typeName: getAircraftType(t.typeCode).name,
}));

export function aircraftOfType(code: AircraftTypeCode): Aircraft[] {
  return FLEET.filter((a) => a.typeCode === code);
}

export function getAircraft(tail: string): Aircraft {
  const aircraft = FLEET.find((a) => a.tail === tail);
  if (!aircraft) throw new RangeError(`Unknown tail ${tail}`);
  return aircraft;
}
