'use client';

import { useState } from 'react';

import type { Photo } from '@/config/media';
import { useI18n } from '@/i18n/i18n-provider';

/** An owner-supplied photo. A missing file removes itself, leaving the drawn view. */
export function MediaPhoto({ photo }: { photo: Photo | undefined }) {
  const { locale } = useI18n();
  const [broken, setBroken] = useState<string | null>(null);
  if (!photo || broken === photo.src) return null;
  return (
    <figure className="flex flex-col gap-1">
      {/* Sizes are known and the file is local, so a plain image is enough. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={photo.src}
        alt={photo.alt[locale]}
        width={photo.width}
        height={photo.height}
        loading="lazy"
        decoding="async"
        onError={() => {
          setBroken(photo.src);
        }}
        className="h-auto w-full rounded-control"
      />
      {photo.credit ? <figcaption className="text-small text-ink-muted">{photo.credit}</figcaption> : null}
    </figure>
  );
}
