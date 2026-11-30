import { SRGBColorSpace, TextureLoader, type Texture } from 'three';

import { svgDataUrl, type SvgTexture } from '@/config/liveries';

const cache = new Map<string, { texture: Texture; loaded: Promise<void> }>();

function entry(source: SvgTexture) {
  const url = svgDataUrl(source);
  let found = cache.get(url);
  if (!found) {
    let done: () => void = () => undefined;
    const loaded = new Promise<void>((resolve) => {
      done = resolve;
    });
    const texture = new TextureLoader().load(url, () => {
      done();
    });
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    found = { texture, loaded };
    cache.set(url, found);
  }
  return found;
}

/**
 * GPU texture for an SVG livery texture. Loaded from a data: URL, so no
 * network request. Cached because textures are renderer-independent and
 * survive a remount after a lost context.
 */
export function liveryTexture(source: SvgTexture): Texture {
  return entry(source).texture;
}

/** Resolves once the image is decoded, so scenes that draw on demand can redraw. */
export function liveryTextureLoaded(source: SvgTexture): Promise<void> {
  return entry(source).loaded;
}
