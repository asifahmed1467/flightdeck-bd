# Liveries

Aircraft paint schemes for the procedural 3D aircraft and the 2.5D fallback.
Every livery here is an original demo design built from nokshi kantha
running-stitch motifs. None of them copies or imitates a real airline.

Real airline liveries may only be added with written permission from that airline.

## What a livery is

A `Livery` (see `types.ts`) has:

- `primary` and `secondary` colours (belly band and tail; cheatline and leading edge),
  plus `body`, `stitch`, `engine` and `window` colours;
- `texture.fuselage`: an SVG wrap for the fuselage (x around the circumference with
  the crown at both edges and the belly in the middle, y along the length, nose at the top);
- `texture.tail`: an SVG for the tail fin (x = 0 is the leading edge side, top is the tip).

Textures are SVG strings authored in code, so there are no image files and no network
requests. The 3D aircraft accept any livery; `src/config/brand.ts` picks the default
with `defaultLivery`.

## How to add a livery

1. Make sure you have the right to use the design. For a real airline that means its
   written permission; keep a record of it.
2. Add the id to `liveryIds` in `types.ts`. Ids are lowercase kebab-case and are
   referenced by the fleet data, so never rename an existing one.
3. Create `<id>.ts` next to the others. Reuse `fuselageTexture()` and `tailTexture()`
   from `svg.ts` and draw the motif with `stitchAttrs()`; keep each SVG under 8 KB and
   do not reference external URLs, fonts or images.
4. Register it in `liveries` in `index.ts`.
5. Run `pnpm test`: `liveries.test.ts` checks ids, colours and textures.
6. To make it the default, set `defaultLivery` in `src/config/brand.ts`.
