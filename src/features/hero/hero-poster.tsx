import { getLivery, type LiveryId } from '@/config/liveries';
import { brand } from '@/config/brand';
import { skyPalettes, type SkyPhase } from '@/features/three/sky';

import { CloudLayer } from './cloud-layer';

/** Fixed star field (percent positions) so server and client render the same. */
const STARS = Array.from({ length: 40 }, (_, i) => ({ x: (i * 37 + 11) % 100, y: (i * 53 + 7) % 46 }));
/** Fixed light motes, same on server and client. */
const SPARKS = Array.from({ length: 14 }, (_, i) => ({
  x: (i * 29 + 5) % 97,
  y: 40 + ((i * 41) % 55),
  delay: (i * 0.9) % 7,
  duration: 6 + (i % 4) * 1.5,
}));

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
              className="absolute size-0.5 rounded-full motion-safe:animate-twinkle"
              style={{
                left: `${star.x}%`,
                top: `${star.y}%`,
                background: sky.sun,
                animationDelay: `${(star.x % 7) * 0.4}s`,
              }}
            />
          ))
        : null}

      {/* Slow aurora of brand light washing over the sky. */}
      <div
        className="hero-aurora pointer-events-none absolute -inset-1/4 opacity-60 mix-blend-soft-light motion-safe:animate-aurora"
      />

      {/* Sun or moon, with slowly turning rays. */}
      <span
        className="absolute size-20 md:size-28"
        style={{
          left: `${50 + sky.sunAzimuth * 0.8}%`,
          top: `${52 - sky.sunElevation * 0.75}%`,
          ...drift(3),
        }}
      >
        <span
          className="hero-rays absolute -inset-[180%] rounded-full opacity-50 motion-safe:animate-sun-rays"
          style={{ ['--sun' as string]: sky.sun }}
        />
        <span
          className="absolute inset-0 rounded-full motion-safe:animate-sun-pulse"
          style={{ background: sky.sun, boxShadow: `0 0 80px 36px ${sky.sun}55` }}
        />
      </span>

      {/* Drifting motes of light. */}
      {SPARKS.map((spark) => (
        <span
          key={spark.x}
          className="hero-spark absolute size-1.5 rounded-full opacity-0 motion-safe:animate-float-up"
          style={{
            left: `${spark.x}%`,
            top: `${spark.y}%`,
            animationDelay: `${spark.delay}s`,
            animationDuration: `${spark.duration}s`,
          }}
        />
      ))}

      {/* At altitude: only sky and cloud, far layers first. */}
      <CloudLayer
        light={sky.cloud}
        shade={sky.cloudShade}
        seed={11}
        cover={0.5}
        scale={1.6}
        seconds={90}
        top="4%"
        height="52%"
        opacity={0.7}
        mask="linear-gradient(transparent, black 35%, black 60%, transparent)"
      />
      {/* Cloud deck below the aircraft. */}
      <CloudLayer
        light={sky.cloud}
        shade={sky.cloudShade}
        seed={4}
        cover={0.44}
        scale={0.9}
        seconds={45}
        top="48%"
        height="54%"
        mask="linear-gradient(transparent, black 45%)"
      />

      {/* Original turboprop, side view, nose to the left: flies in, then bobs. */}
      <div className="absolute inset-0 motion-safe:animate-plane-fly">
        <div className="absolute inset-0 motion-safe:animate-plane-bob">
          <svg
            viewBox="0 0 360 150"
            overflow="visible"
            className="absolute top-[11%] left-[8%] w-[84%] max-w-xl md:top-[28%] md:left-[3%] md:w-[52%] md:max-w-3xl"
            style={drift(14)}
          >
            <defs>
              <linearGradient id="plane-trail" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#ffffff" stopOpacity="0.9" />
                <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="plane-glint" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
                <stop offset="0.5" stopColor="#ffffff" stopOpacity="0.85" />
                <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
              </linearGradient>
              <clipPath id="plane-hull">
                <path d="M14 92C20 76 44 66 74 66h190c30 0 62 2 76 6l-4 8c-30 14-60 24-100 26H78C44 106 20 102 14 92Z" />
              </clipPath>
              <linearGradient id="plane-paint" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#00a6d6" />
                <stop offset="0.35" stopColor="#2447d8" />
                <stop offset="0.68" stopColor="#d6246e" />
                <stop offset="1" stopColor="#ff8a00" />
              </linearGradient>
              <linearGradient id="plane-body" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#ffffff" />
                <stop offset="1" stopColor="#cfdcf2" />
              </linearGradient>
            </defs>
            {/* Twin contrails streaming behind. */}
            <g className="motion-safe:animate-contrail">
              <rect x={330} y={74} width={560} height={5} rx={2.5} fill="url(#plane-trail)" />
              <rect x={190} y={84} width={700} height={4} rx={2} fill="url(#plane-trail)" opacity={0.7} />
            </g>
            <path d="M262 74 306 14h26l-14 62Z" fill="url(#plane-paint)" />
            <path d="M279 62 314 14h8l-30 52Z" fill="#ffb000" />
            <path d="M284 16h62l-6 8h-62Z" fill="url(#plane-paint)" />
            <path
              d="M14 92C20 76 44 66 74 66h190c30 0 62 2 76 6l-4 8c-30 14-60 24-100 26H78C44 106 20 102 14 92Z"
              fill="url(#plane-body)"
            />
            <path
              d="M20 96c14 7 34 10 58 10h158c34-1 62-8 90-21-40 5-70 8-100 8H56c-14 0-28 1-36 3Z"
              fill="url(#plane-paint)"
            />
            <path d="M38 89h232" stroke="#ffb000" strokeWidth={3} fill="none" />
            <path d="M44 94h210" stroke={livery.stitch} strokeWidth={1.5} strokeDasharray="6 4" fill="none" />
            <path d="M30 80c8-8 18-11 30-12l-4 11Z" fill={livery.window} />
            <path
              d="M78 79h180"
              stroke={livery.window}
              strokeWidth={7}
              strokeDasharray="5 8"
              strokeLinecap="round"
            />
            <path d="M130 62h82l8 7h-96Z" fill="url(#plane-body)" />
            <rect x={122} y={66} width={62} height={20} rx={10} fill="url(#plane-paint)" />
            <ellipse
              className="motion-safe:animate-prop-blur"
              cx={120}
              cy={76}
              rx={3}
              ry={38}
              fill={livery.window}
              opacity={0.25}
            />
            <circle cx={122} cy={76} r={6} fill="#ffb000" />
            <text x={222} y={74.5} fontSize={9} fontWeight={800} textAnchor="middle" fill="#1d3fa8">
              {brand.name.en.toUpperCase()}
            </text>
            {/* Sunlight sliding along the fuselage. */}
            <g clipPath="url(#plane-hull)">
              <rect
                x={0}
                y={60}
                width={70}
                height={50}
                fill="url(#plane-glint)"
                className="motion-safe:animate-glint"
                opacity={0}
              />
            </g>
            {sky.navLights ? <circle cx={346} cy={19} r={2.5} fill="#ff3b3b" /> : null}
          </svg>
        </div>
      </div>

      {/* A thin, fast wisp passes in front of the aircraft. */}
      <CloudLayer
        light={sky.cloud}
        shade={sky.cloudShade}
        seed={27}
        cover={0.5}
        scale={0.7}
        seconds={16}
        top="62%"
        height="42%"
        opacity={0.8}
        mask="linear-gradient(transparent, black 60%)"
      />
    </div>
  );
}
