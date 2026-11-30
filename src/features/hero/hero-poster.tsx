import { getLivery, type LiveryId } from '@/config/liveries';
import { brand } from '@/config/brand';
import { skyPalettes, type SkyPhase } from '@/features/three/sky';

/** Fixed star field (percent positions) so server and client render the same. */
const STARS = Array.from({ length: 40 }, (_, i) => ({ x: (i * 37 + 11) % 100, y: (i * 53 + 7) % 46 }));

const CLOUDS = [
  { left: '-6%', top: '9%', width: '46%', depth: 6 },
  { left: '62%', top: '5%', width: '38%', depth: 10 },
  { left: '48%', top: '38%', width: '58%', depth: 18 },
  { left: '-12%', top: '48%', width: '52%', depth: 24 },
];

/** Layers drift by --px / --py (set by the parent from pointer or tilt). */
const drift = (depth: number) => ({
  transform: `translate3d(calc(var(--px, 0) * ${-depth}px), calc(var(--py, 0) * ${depth / 2}px), 0)`,
});

/**
 * The 2.5D hero: layered SVG sky, delta and an original turboprop in the
 * configured livery. It is the poster while 3D loads and the whole hero on
 * devices without it. Decorative: hidden from assistive technology.
 */
export function HeroPoster({ phase, liveryId }: { phase: SkyPhase; liveryId: LiveryId }) {
  const sky = skyPalettes[phase];
  const livery = getLivery(liveryId);

  return (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{ background: `linear-gradient(${sky.zenith}, ${sky.horizon} 62%, ${sky.haze})` }}
    >
      {sky.stars
        ? STARS.map((star) => (
            <span
              key={`${star.x}-${star.y}`}
              className="absolute size-0.5 rounded-full"
              style={{ left: `${star.x}%`, top: `${star.y}%`, background: sky.sun }}
            />
          ))
        : null}

      {/* Sun or moon. */}
      <span
        className="absolute size-20 rounded-full md:size-28"
        style={{
          left: `${50 + sky.sunAzimuth * 0.8}%`,
          top: `${52 - sky.sunElevation * 0.75}%`,
          background: sky.sun,
          boxShadow: `0 0 80px 36px ${sky.sun}55`,
          ...drift(3),
        }}
      />

      {/* Stylised delta: braided rivers, fields and sand banks. */}
      <svg
        className="absolute inset-x-[-4%] bottom-0 h-[44%] w-[108%]"
        viewBox="0 0 400 200"
        preserveAspectRatio="xMidYMin slice"
        style={drift(8)}
      >
        <path d="M0 22Q100 6 200 18T400 14V200H0Z" fill={sky.land} />
        <path
          d="M0 60Q90 40 180 62T400 48V90Q300 108 200 92T0 112Z M60 200Q130 130 250 128T400 96V134Q320 150 268 164T190 200Z"
          fill={sky.landAlt}
        />
        <g fill="none" strokeLinecap="round">
          <path
            d="M196 18C170 40 250 58 214 86S120 118 150 150S130 186 92 206"
            stroke={sky.sand}
            strokeWidth={22}
          />
          <path
            d="M196 18C170 40 250 58 214 86S120 118 150 150S130 186 92 206"
            stroke={sky.river}
            strokeWidth={15}
          />
          <path
            d="M214 86C262 102 330 112 306 146S350 186 372 206 M150 150C200 160 230 178 232 206 M196 40C140 48 90 80 20 72"
            stroke={sky.river}
            strokeWidth={6}
          />
        </g>
      </svg>
      <div
        className="absolute inset-x-0 bottom-[34%] h-[18%]"
        style={{ background: `linear-gradient(transparent, ${sky.haze}, transparent)` }}
      />

      {CLOUDS.map((cloud, index) => (
        <div
          key={cloud.left + cloud.top}
          className="absolute inset-0 motion-safe:animate-cloud-pass"
          style={{
            animationDuration: `${18 + index * 5}s`,
            animationDelay: `-${(9 + index * 2.5).toFixed(1)}s`,
          }}
        >
          <svg
            viewBox="0 0 200 80"
            className="absolute"
            style={{ left: cloud.left, top: cloud.top, width: cloud.width, ...drift(cloud.depth) }}
          >
            <g opacity={0.85} style={{ filter: 'blur(3px)' }}>
              <path
                d="M24 62a18 18 0 0 1 14-30a30 30 0 0 1 54-8a26 26 0 0 1 44 12a22 22 0 0 1 38 26Z"
                fill={sky.cloudShade}
              />
              <path
                d="M32 54a16 16 0 0 1 14-24a28 28 0 0 1 48-8a24 24 0 0 1 40 12a18 18 0 0 1 30 20Z"
                fill={sky.cloud}
              />
            </g>
          </svg>
        </div>
      ))}

      {/* Original turboprop, side view, nose to the left: flies in, then bobs. */}
      <div className="absolute inset-0 motion-safe:animate-plane-fly">
        <div className="absolute inset-0 motion-safe:animate-plane-bob">
          <svg
            viewBox="0 0 360 150"
            className="absolute top-[11%] left-[8%] w-[84%] max-w-xl md:top-[28%] md:left-[3%] md:w-[52%] md:max-w-3xl"
            style={drift(14)}
          >
            <path d="M262 74 306 14h26l-14 62Z" fill={livery.primary} />
            <path d="M279 62 314 14h8l-30 52Z" fill={livery.secondary} />
            <path d="M284 16h62l-6 8h-62Z" fill={livery.primary} />
            <path
              d="M14 92C20 76 44 66 74 66h190c30 0 62 2 76 6l-4 8c-30 14-60 24-100 26H78C44 106 20 102 14 92Z"
              fill={livery.body}
            />
            <path
              d="M20 96c14 7 34 10 58 10h158c34-1 62-8 90-21-40 5-70 8-100 8H56c-14 0-28 1-36 3Z"
              fill={livery.primary}
            />
            <path d="M38 89h232" stroke={livery.secondary} strokeWidth={3} fill="none" />
            <path d="M44 94h210" stroke={livery.stitch} strokeWidth={1.5} strokeDasharray="6 4" fill="none" />
            <path d="M30 80c8-8 18-11 30-12l-4 11Z" fill={livery.window} />
            <path
              d="M78 79h180"
              stroke={livery.window}
              strokeWidth={7}
              strokeDasharray="5 8"
              strokeLinecap="round"
            />
            <path d="M130 62h82l8 7h-96Z" fill={livery.body} />
            <rect x={122} y={66} width={62} height={20} rx={10} fill={livery.engine} />
            <ellipse
              className="motion-safe:animate-prop-blur"
              cx={120}
              cy={76}
              rx={3}
              ry={38}
              fill={livery.window}
              opacity={0.25}
            />
            <circle cx={122} cy={76} r={6} fill={livery.secondary} />
            <text x={222} y={74.5} fontSize={9} fontWeight={800} textAnchor="middle" fill={livery.primary}>
              {brand.name.en.toUpperCase()}
            </text>
            {sky.navLights ? <circle cx={346} cy={19} r={2.5} fill="#ff3b3b" /> : null}
          </svg>
        </div>
      </div>
    </div>
  );
}
