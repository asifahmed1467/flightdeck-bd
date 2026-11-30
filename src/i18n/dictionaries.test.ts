import { describe, expect, it } from 'vitest';

import { locales, negotiateLocale } from './config';
import { format } from './dictionary';
import { getDictionary } from './get-dictionary';
import { bn } from './dictionaries/bn';
import { en } from './dictionaries/en';

type Leaf = [path: string, value: string];

function leaves(node: unknown, prefix = ''): Leaf[] {
  if (typeof node === 'string') return [[prefix, node]];
  if (node === null || typeof node !== 'object') {
    throw new Error(`Non-string leaf at ${prefix}`);
  }
  return Object.entries(node).flatMap(([key, value]) => leaves(value, prefix ? `${prefix}.${key}` : key));
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('dictionaries', () => {
  const enLeaves = new Map(leaves(en));
  const bnLeaves = new Map(leaves(bn));

  it('en and bn have exactly the same keys', () => {
    expect([...bnLeaves.keys()].sort()).toEqual([...enLeaves.keys()].sort());
  });

  it('has no empty strings', () => {
    for (const [path, value] of [...enLeaves, ...bnLeaves]) {
      expect(value.trim(), path).not.toBe('');
    }
  });

  it('uses the same placeholders in both languages', () => {
    for (const [path, value] of enLeaves) {
      expect(placeholders(bnLeaves.get(path) ?? ''), path).toEqual(placeholders(value));
    }
  });

  it('bn copy is actually Bangla (apart from language endonyms)', () => {
    const bengali = /[ঀ-৿]/;
    for (const [path, value] of bnLeaves) {
      if (path === 'common.languageNames.en') continue;
      expect(value, path).toMatch(bengali);
    }
  });

  it('returns a dictionary for every locale', () => {
    for (const locale of locales) expect(getDictionary(locale)).toBeDefined();
  });
});

describe('format', () => {
  it('fills placeholders and leaves unknown ones visible', () => {
    expect(format('Hi {name}, {missing}', { name: 'Rina' })).toBe('Hi Rina, {missing}');
  });
});

describe('negotiateLocale', () => {
  it.each([
    [null, 'en'],
    ['', 'en'],
    ['bn-BD,bn;q=0.9,en;q=0.8', 'bn'],
    ['en-US,en;q=0.9,bn;q=0.8', 'en'],
    ['fr-FR,bn;q=0.5', 'bn'],
    ['en;q=0.2,bn;q=0.9', 'bn'],
    ['bn;q=0,en', 'en'],
    ['de,fr', 'en'],
  ])('%s -> %s', (header, expected) => {
    expect(negotiateLocale(header)).toBe(expected);
  });
});
