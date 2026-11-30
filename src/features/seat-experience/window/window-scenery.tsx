import type { AircraftType } from '@/contracts/flight';
import { getLivery, type LiveryId } from '@/config/liveries';
import type { SkyPalette } from '@/features/three/sky';

import type { WindowSight } from './window-model';

/** Parallax cloud layers: far ones are small and slow, near ones large and fast. */
const layers = [
  { top: 38, size: 22, seconds: 38, opacity: 0.55, at: [8, 52, 80] },
  { top: 55, size: 38, seconds: 20, opacity: 0.8, at: [0, 62] },
  { top: 76, size: 70, seconds: 9, opacity: 0.95, at: [25] },
];

const STARS = [
  [18, 12],
  [34, 24],
  [52, 9],
  [67, 19],
  [81, 30],
  [24, 36],
  [60, 33],
  [44, 17],
  [73, 8],
  [12, 27],
] as const;

function Cloud({ palette }: { palette: SkyPalette }) {
  return (
    <svg viewBox="0 0 100 44" className="block w-full">
      <path
        d="M10 36c-12-3-8-18 5-16C16 8 34 4 42 15c6-14 32-10 32 6 14-6 30 8 16 15Z"
        fill={palette.cloud}
      />
      <path d="M10 36c20 6 60 6 80 0 4-2 6-5 6-8-8 8-74 10-92 2 0 3 2 5 6 6Z" fill={palette.cloudShade} />
    </svg>
  );
}

function Wing({
  sight,
  kind,
  liveryId,
}: {
  sight: WindowSight;
  kind: AircraftType['kind'];
  liveryId: LiveryId;
}) {
  const livery = getLivery(liveryId);
  const high = kind === 'turboprop';
  const shift = sight.wingOffset * 150;
  // Drawn for a left window (nose to the right); mirrored for the right side.
  const mirror = sight.drift === 'right' ? 'translate(300 0) scale(-1 1)' : undefined;
  return (
    <svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
      <g transform={mirror}>
        <g transform={`translate(${String(shift)} 0)`}>
          {high ? (
            <>
              <path
                d="M330 40 20 112l-6 14 40 4 276-8Z"
                fill={livery.body}
                stroke={livery.primary}
                strokeWidth={3}
              />
              <path d="M20 112 14 126l16 2 6-20Z" fill={livery.secondary} />
              <path d="M150 112q40-8 78 4l-6 30q-36 10-66 0Z" fill={livery.engine} />
            </>
          ) : (
            <>
              <path
                d="M360 420 250 400 52 262l-4-12 34 2 278 58Z"
                fill={livery.body}
                stroke={livery.primary}
                strokeWidth={3}
              />
              <path d="M52 262 26 206l18-2 38 48Z" fill={livery.primary} />
              <path
                d="M82 258 330 318"
                stroke={livery.secondary}
                strokeWidth={3}
                strokeDasharray="8 6"
                fill="none"
              />
              <ellipse cx={232} cy={366} rx={52} ry={22} fill={livery.engine} />
              <ellipse cx={278} cy={370} rx={9} ry={20} fill="#24282c" />
            </>
          )}
          {sight.propeller ? (
            <g transform="translate(232 134) scale(0.4 1)">
              <circle r={92} fill="#2b2f33" opacity={0.14} />
              <g className="motion-safe:animate-prop-spin">
                {[0, 60, 120, 180, 240, 300].map((angle) => (
                  <path
                    key={angle}
                    d="M-6 0q-5-60 4-90 14 24 9 90Z"
                    fill="#2b2f33"
                    opacity={0.7}
                    transform={`rotate(${String(angle)})`}
                  />
                ))}
              </g>
              <circle r={12} fill={livery.secondary} />
            </g>
          ) : null}
        </g>
      </g>
    </svg>
  );
}

export function WindowScenery({
  sight,
  palette,
  kind,
  liveryId,
}: {
  sight: WindowSight;
  palette: SkyPalette;
  kind: AircraftType['kind'];
  liveryId: LiveryId;
}) {
  const sunLeft = sight.drift === 'left' ? 30 : 62;
  return (
    <div
      aria-hidden="true"
      data-drift={sight.drift}
      className="absolute inset-0 overflow-hidden"
      style={{ background: `linear-gradient(${palette.zenith}, ${palette.horizon} 66%, ${palette.haze})` }}
    >
      {palette.stars
        ? STARS.map(([x, y]) => (
            <span
              key={`${String(x)}-${String(y)}`}
              className="absolute size-1 rounded-full bg-on-primary"
              style={{ left: `${String(x)}%`, top: `${String(y)}%` }}
            />
          ))
        : null}
      {sight.sunInView || palette.stars ? (
        <span
          className="absolute size-10 rounded-full"
          style={{
            left: `${String(sunLeft)}%`,
            top: `${String(Math.max(10, 52 - palette.sunElevation * 0.7))}%`,
            background: palette.sun,
            boxShadow: `0 0 40px 16px ${palette.sun}66`,
          }}
        />
      ) : null}
      {/* The delta far below, with a winding river. */}
      <svg
        viewBox="0 0 100 30"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 h-1/4 w-full opacity-90"
      >
        <path d="M0 6q50-8 100 0v24H0Z" fill={palette.land} />
        <path d="M0 18q25-8 45 0t55-4" fill="none" stroke={palette.river} strokeWidth={3} />
        <path d="M30 30q10-8 14-13" fill="none" stroke={palette.river} strokeWidth={1.5} />
        <path d="M0 24q30 6 60 0t40 3" fill="none" stroke={palette.landAlt} strokeWidth={2} />
      </svg>
      {layers.map((layer, i) => (
        <div
          key={layer.seconds}
          className="absolute inset-x-0 motion-safe:animate-cloud-drift"
          style={{
            top: `${String(layer.top)}%`,
            opacity: layer.opacity,
            animationDuration: `${String(layer.seconds)}s`,
            animationDelay: `-${String(layer.seconds / 2 + i)}s`,
            animationDirection: sight.drift === 'left' ? 'normal' : 'reverse',
          }}
        >
          {layer.at.map((x) => (
            <span
              key={x}
              className="absolute"
              style={{ left: `${String(x)}%`, width: `${String(layer.size)}%` }}
            >
              <Cloud palette={palette} />
            </span>
          ))}
        </div>
      ))}
      {sight.wing ? <Wing sight={sight} kind={kind} liveryId={liveryId} /> : null}
    </div>
  );
}
