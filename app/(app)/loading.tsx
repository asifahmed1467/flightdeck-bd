import { StitchProgress } from '@/components/states/stitch-progress';
import { getI18n } from '@/i18n/get-locale';

export default async function Loading() {
  const { t } = await getI18n();
  return (
    <div className="flex flex-col gap-8">
      <div aria-hidden="true" className="flex flex-col gap-3">
        <div className="h-9 w-2/3 max-w-sm rounded-control bg-surface-sunken" />
        <div className="h-4 w-full max-w-xl rounded-control bg-surface-sunken" />
      </div>
      <div className="kantha-texture flex min-h-64 items-center justify-center rounded-card border border-line">
        <StitchProgress label={t.states.loading} />
      </div>
    </div>
  );
}
