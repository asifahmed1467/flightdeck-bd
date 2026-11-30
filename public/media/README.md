# Photo slot

Drop your own plane and seat photographs here, then list them in `src/config/media.ts`.
The app ships with none and falls back to its 3D and illustrated views.

Rules:

- Only photos you own or hold a written licence for.
- No airline name, logo or livery may be visible (project rule).
- No identifiable people without their consent.
- Files must be served from this folder: the Content-Security-Policy blocks other origins.
- Everything in this folder is public.

Suggested size: 1200 x 800 (3:2), WebP or JPEG, under 200 KB each.
Name folders by description, for example `long-turboprop/`, `classic-turboprop/`, `narrowbody/`.

Example entry in `src/config/media.ts` (keys are the internal type codes, and the cabin classes
`BIZ`, `POSH`, `STD`, `LITE`):

```ts
export const AIRCRAFT_PHOTOS: Partial<Record<AircraftTypeCode, AircraftPhotos>> = {
  'TP-72': {
    plane: {
      src: '/media/classic-turboprop/plane.webp',
      alt: { en: 'The turboprop on the apron', bn: 'অ্যাপ্রনে থাকা টার্বোপ্রপ' },
      width: 1200,
      height: 800,
    },
    seats: {
      STD: {
        src: '/media/classic-turboprop/standard-seat.webp',
        alt: { en: 'Economy Standard seats', bn: 'ইকোনমি স্ট্যান্ডার্ড আসন' },
        width: 1200,
        height: 800,
      },
    },
  },
};
```
