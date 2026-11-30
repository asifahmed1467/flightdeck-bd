import type { LiveryId } from '@/config/liveries';
import type { AircraftType } from '@/contracts/flight';
import type { Seat } from '@/contracts/seat-map';
import type { SkyPalette } from '@/features/three/sky';

import { seatColours } from '../seat-colours';
import type { WindowSight } from '../window/window-model';
import { WindowScenery } from '../window/window-scenery';

import type { Stage } from './journey';

/**
 * The 2.5D view from a seat, for devices without 3D. The seat ahead is drawn nearer or
 * farther according to the real pitch.
 */
export function SeatIllustration({
  seat,
  aircraftType,
  liveryId,
  sight,
  palette,
  stage,
  pitchInches,
}: {
  seat: Seat;
  aircraftType: AircraftType;
  liveryId: LiveryId;
  sight: WindowSight;
  palette: SkyPalette;
  stage: Stage;
  pitchInches: number;
}) {
  const left = seat.side === 'left';
  const window = seat.features.includes('window');
  /** 29 inches fills the view; more pitch pushes the seat ahead away. */
  const near = 29 / pitchInches;
  const colour = seatColours(seat.classCode, 'available').shell;
  const grounded = stage === 'taxi' || stage === 'landing';
  const neighbours = [-1, 1];

  return (
    <div className="absolute inset-0 overflow-hidden bg-surface-sunken">
      {/* Overhead bins. */}
      <div className="absolute inset-x-0 top-0 h-[16%] rounded-b-[40%] border-b-4 border-line bg-surface-raised shadow" />
      <div
        className={`absolute top-[20%] overflow-hidden rounded-[50%/42%] border-8 border-surface-raised shadow-lg ${left ? 'left-[3%]' : 'right-[3%]'} ${window ? 'h-[46%] w-[34%]' : 'h-[26%] w-[18%]'}`}
      >
        <WindowScenery sight={sight} palette={palette} kind={aircraftType.kind} liveryId={liveryId} />
        {grounded ? (
          <span className="absolute inset-x-0 bottom-0 h-1/4" style={{ background: palette.land }} />
        ) : null}
      </div>
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full">
        <path d="M0 262H400V300H0Z" className="fill-ink-muted" />
        <path d="M200 262V300" className="stroke-thread" strokeWidth={3} strokeDasharray="8 6" />
        <g transform={`translate(200 ${String(250 + near * 40)}) scale(${String(near)})`}>
          {neighbours.map((n) => (
            <g key={n} transform={`translate(${String(n * 150)} -6) scale(0.86)`} opacity={0.75}>
              <rect x={-55} y={-185} width={110} height={175} rx={28} fill={colour} />
              <rect x={-38} y={-178} width={76} height={34} rx={12} className="fill-thread" />
            </g>
          ))}
          <rect x={-72} y={-205} width={144} height={200} rx={34} fill={colour} />
          <rect x={-52} y={-195} width={104} height={44} rx={14} className="fill-thread" />
          <rect
            x={-60}
            y={-190}
            width={120}
            height={178}
            rx={26}
            fill="none"
            className="stroke-surface"
            strokeWidth={2}
            strokeDasharray="9 7"
          />
          <rect x={-50} y={-120} width={100} height={58} rx={8} className="fill-line" />
          <rect x={-46} y={-52} width={92} height={22} rx={5} className="fill-surface-raised" />
        </g>
      </svg>
    </div>
  );
}
