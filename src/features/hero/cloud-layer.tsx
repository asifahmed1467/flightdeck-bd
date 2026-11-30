/**
 * Photographic-looking clouds from SVG fractal noise. Each layer is one
 * seamlessly tiling image that scrolls sideways, so the browser rasterises
 * the noise once and only moves it.
 */
const TILE_W = 1200;
const TILE_H = 400;

const channels = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3));

function cloudImage(seed: number, light: string, shade: string, cover: number, scale: number): string {
  const filter = (id: string, colour: string, threshold: number, sharpness: number) => {
    const [r = '1', g = '1', b = '1'] = channels(colour);
    return (
      `<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">` +
      `<feTurbulence type="fractalNoise" baseFrequency="${0.004 * scale} ${0.009 * scale}" numOctaves="6" seed="${seed}" stitchTiles="stitch"/>` +
      `<feColorMatrix values="0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} ${sharpness} 0 0 0 ${-threshold * sharpness}"/></filter>`
    );
  };
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE_W}" height="${TILE_H}">` +
    filter('s', shade, cover, 4) +
    filter('l', light, cover + 0.04, 4.5) +
    `<rect width="100%" height="100%" filter="url(#s)"/>` +
    // The lit tops sit a little higher than the shaded bases.
    `<rect y="-14" width="100%" height="100%" filter="url(#l)"/></svg>`;
  return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
}

export interface CloudLayerProps {
  seed: number;
  light: string;
  shade: string;
  /** Noise threshold: lower means more cloud. */
  cover: number;
  /** Higher means smaller clouds. */
  scale: number;
  /** Seconds for one tile to pass; nearer layers are faster. */
  seconds: number;
  /** Vertical placement inside the sky. */
  top: string;
  height: string;
  /** CSS mask that fades the layer's edges. */
  mask: string;
  opacity?: number;
}

export function CloudLayer(props: CloudLayerProps) {
  const { seed, light, shade, cover, scale, seconds, top, height, mask, opacity = 1 } = props;
  return (
    <div className="absolute inset-x-0" style={{ top, height, opacity, maskImage: mask }}>
      <div
        className="absolute inset-y-0 motion-safe:animate-cloud-scroll"
        style={{
          left: -TILE_W,
          right: 0,
          backgroundImage: cloudImage(seed, light, shade, cover, scale),
          backgroundRepeat: 'repeat-x',
          backgroundSize: `${TILE_W}px 100%`,
          animationDuration: `${seconds}s`,
        }}
      />
    </div>
  );
}
