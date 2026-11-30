'use client';

import { useEffect } from 'react';

import { FailurePanel } from '@/components/states/failure-panel';
import { StatePanel } from '@/components/states/state-panel';
import { StitchProgress } from '@/components/states/stitch-progress';
import { BoardingPassResponseSchema } from '@/contracts/boarding-pass';
import { useApiQuery } from '@/features/api/use-api-query';
import { SignInPanel } from '@/features/checkout/sign-in-panel';
import { useI18n } from '@/i18n/i18n-provider';

import { FirstFlightGuide } from './first-flight-guide';
import { PassActions } from './pass-actions';
import { PassCard } from './pass-card';
import { forgetPass, loadPass, savePass } from './pass-store';

export function BoardingPass({ pnr }: { pnr: string }) {
  const { t } = useI18n();
  const copy = t.pass;
  const query = useApiQuery(`/api/boarding-pass/${encodeURIComponent(pnr)}`, BoardingPassResponseSchema);
  const { failure } = query;
  const code = failure?.kind === 'api' ? failure.code : null;
  // Only a lost or unreachable service falls back to the saved copy.
  const unreachable = failure !== null && (failure.kind !== 'api' || code === 'UPSTREAM_UNAVAILABLE');
  const copyOnDevice = unreachable ? loadPass(pnr) : null;
  const data = query.data ?? copyOnDevice;

  useEffect(() => {
    if (query.data) savePass(query.data);
  }, [query.data]);
  useEffect(() => {
    if (code === 'INVALID_STATE' || code === 'NOT_FOUND') forgetPass(pnr);
  }, [code, pnr]);

  if (!data) {
    if (code === 'UNAUTHORIZED') return <SignInPanel returnPath={`/book/result?pnr=${pnr}`} />;
    if (code === 'INVALID_STATE') {
      return <StatePanel tone="empty" title={copy.unconfirmed.title} body={copy.unconfirmed.body} />;
    }
    if (failure) return <FailurePanel failure={failure} onRetry={query.reload} />;
    return <StitchProgress label={copy.loading} className="py-10" />;
  }

  return (
    <div className="flex flex-col gap-6">
      {copyOnDevice ? (
        <p
          role="status"
          className="rounded-control border border-warning px-3 py-2 text-center font-semibold"
        >
          {copy.offlineCopy}
        </p>
      ) : null}
      {data.passengers.map((passenger) => (
        <div key={passenger.passengerId} className="flex flex-col gap-3">
          <PassCard data={data} passenger={passenger} />
          <PassActions data={data} passenger={passenger} />
        </div>
      ))}
      <FirstFlightGuide flight={data.flight} open={data.passengers.some((p) => p.firstFlight)} />
    </div>
  );
}
