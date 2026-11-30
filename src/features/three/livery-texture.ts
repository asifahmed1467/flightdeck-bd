import { SRGBColorSpace, TextureLoader, type Texture } from 'three';

import { svgDataUrl, type SvgTexture } from '@/config/liveries';

const cache = new Map<string, Texture>();

/**
 * GPU texture for an SVG livery texture. Loaded from a data: URL, so no
 * network request. Cached because textures are renderer-independent and
 * survive a remount after a lost context.
 */
export function liveryTexture(source: SvgTexture): Texture {
  const url = svgDataUrl(source);
  let texture = cache.get(url);
  if (!texture) {
    texture = new TextureLoader().load(url);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    cache.set(url, texture);
  }
  return texture;
}
