import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { brand } from '../brand';

import { getLivery, isLiveryId, liveries, liveryIds, svgDataUrl } from './index';

const hex = /^#[0-9a-f]{6}$/i;

describe('livery registry', () => {
  it('has exactly the agreed ids', () => {
    expect([...liveryIds]).toEqual(['nokshi-lotus', 'nokshi-river', 'nokshi-sunrise']);
    expect(Object.keys(liveries).sort()).toEqual([...liveryIds].sort());
  });

  it('each entry carries its own id', () => {
    for (const id of liveryIds) expect(getLivery(id).id).toBe(id);
  });

  it('brand default livery is registered', () => {
    expect(isLiveryId(brand.defaultLivery)).toBe(true);
    expect(isLiveryId('some-airline')).toBe(false);
  });

  it.each(liveryIds)('%s has valid colours and names', (id) => {
    const l = getLivery(id);
    for (const colour of [l.primary, l.secondary, l.body, l.stitch, l.engine, l.window]) {
      expect(colour).toMatch(hex);
    }
    expect(l.primary.toLowerCase()).not.toBe(l.secondary.toLowerCase());
    expect(l.name.en.length).toBeGreaterThan(0);
    expect(l.name.bn).toMatch(/[ঀ-৿]/);
  });

  it.each(liveryIds)('%s has small, self-contained SVG textures', (id) => {
    for (const texture of Object.values(getLivery(id).texture)) {
      expect(texture.svg.startsWith('<svg')).toBe(true);
      expect(texture.svg).toContain(`width="${texture.width}"`);
      expect(texture.svg).toContain(`height="${texture.height}"`);
      expect(texture.svg.length).toBeLessThan(8 * 1024);
      // Only the SVG namespace URL is allowed: no external images, fonts or links.
      expect(texture.svg.replace('http://www.w3.org/2000/svg', '')).not.toMatch(/https?:|href=|url\(/i);
      expect(svgDataUrl(texture).startsWith('data:image/svg+xml')).toBe(true);
    }
  });

  it('contains no real airline names', () => {
    const banned = /biman|us-?bangla|novoair|air astra|regent|boeing|airbus|bombardier|de havilland|atr\b/i;
    expect(JSON.stringify(liveries)).not.toMatch(banned);
  });
});

describe('liveries README', () => {
  it('contains the permission rule verbatim', () => {
    const readme = readFileSync(join(import.meta.dirname, 'README.md'), 'utf8');
    expect(readme).toContain(
      'Real airline liveries may only be added with written permission from that airline.',
    );
  });
});
