'use client';

import Link from 'next/link';
import { useState } from 'react';

import { buttonClass } from '@/components/ui/button-styles';
import type { BoardingPassResponse } from '@/contracts/boarding-pass';
import { skyPalettes, skyPhaseAt } from '@/features/three/sky';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';
import { dhakaDateKey, formatDhakaDateTime } from '@/lib/time';

import { downloadBlob, drawPass, drawStory } from './canvas';
import { passText, type PassPassenger } from './pass-fields';

type Notice = 'making' | 'failed' | 'saved' | 'copied' | null;

/** "Add to wallet" style card, Share-as-Story and the preview link. */
export function PassActions({ data, passenger }: { data: BoardingPassResponse; passenger: PassPassenger }) {
  const { t, locale } = useI18n();
  const copy = t.pass;
  const [notice, setNotice] = useState<Notice>(null);
  const { flight } = data;
  const previewPath = `/book?from=${flight.origin.iata}&to=${flight.destination.iata}&date=${dhakaDateKey(flight.depAt)}`;
  const fileName = (kind: string) => `${kind}-${data.pnr}-${String(passenger.sequence)}.png`;

  async function make(work: () => Promise<void>) {
    setNotice('making');
    try {
      await work();
      setNotice('saved');
    } catch (error) {
      // Closing the share sheet is not a failure.
      setNotice(error instanceof DOMException && error.name === 'AbortError' ? null : 'failed');
    }
  }

  const story = () =>
    make(async () => {
      const seat = passenger.seatNo
        ? format(copy.story.seat, { seat: localDigits(passenger.seatNo, locale) })
        : null;
      const score = passenger.seatScore
        ? format(copy.score, { score: localDigits(passenger.seatScore.score, locale) })
        : null;
      const text = passText(data, passenger, locale, t);
      const link = `${window.location.origin}${previewPath}`;
      const blob = await drawStory({
        brand: text.brand,
        headline: format(copy.story.flying, { from: text.from, to: text.to }),
        detail: [seat, score].filter(Boolean).join(' · '),
        when: formatDhakaDateTime(flight.depAt, locale),
        cta: copy.story.cta,
        link,
        sky: skyPalettes[skyPhaseAt(flight.depAt)],
      });
      const file = new File([blob], fileName('story'), { type: 'image/png' });
      const shareable = typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
      if (shareable) await navigator.share({ files: [file], text: `${copy.story.cta}: ${link}` });
      else downloadBlob(blob, file.name);
    });

  const save = () =>
    make(async () => {
      const text = passText(data, passenger, locale, t);
      downloadBlob(await drawPass(text, passenger.qrToken, data.pnr), fileName('pass'));
    });

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${previewPath}`);
      setNotice('copied');
    } catch {
      setNotice('failed');
    }
  }

  const busy = notice === 'making';
  return (
    <div className="flex flex-col gap-3">
      <section className="flex flex-col gap-2 rounded-card bg-primary-strong p-4 text-on-primary">
        <h3 className="font-semibold">{copy.wallet.heading}</h3>
        <p className="text-small">{copy.wallet.body}</p>
        <button
          type="button"
          disabled={busy}
          onClick={() => void save()}
          className={buttonClass('secondary')}
        >
          {copy.wallet.action}
        </button>
      </section>
      <button type="button" disabled={busy} onClick={() => void story()} className={buttonClass('primary')}>
        {copy.story.action}
      </button>
      <div className="flex flex-wrap justify-center gap-2">
        <Link href={previewPath} className={buttonClass('secondary')}>
          {copy.story.cta}
        </Link>
        <button type="button" onClick={() => void copyLink()} className={buttonClass('secondary')}>
          {copy.story.copyLink}
        </button>
      </div>
      <p role="status" className="text-center text-small font-semibold">
        {notice ? copy.story[notice] : ''}
      </p>
    </div>
  );
}
