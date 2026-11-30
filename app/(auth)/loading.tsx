import { StitchProgress } from '@/components/states/stitch-progress';
import { getI18n } from '@/i18n/get-locale';

export default async function AuthLoading() {
  const { t } = await getI18n();
  return (
    <div className="rounded-card border border-line bg-surface-raised px-6 py-16">
      <StitchProgress label={t.states.loading} />
    </div>
  );
}
