'use client';

import Link from 'next/link';

import { StatePanel } from '@/components/states/state-panel';
import { buttonClass } from '@/components/ui/button-styles';
import { rememberReturnPath } from '@/features/auth/return-path';
import { useI18n } from '@/i18n/i18n-provider';

export function SignInPanel({ returnPath }: { returnPath: string }) {
  const { t } = useI18n();
  return (
    <StatePanel tone="info" title={t.checkout.signedOut.title} body={t.checkout.signedOut.body}>
      <Link
        href="/login"
        className={buttonClass('primary')}
        onClick={() => {
          rememberReturnPath(returnPath);
        }}
      >
        {t.auth.login.submit}
      </Link>
    </StatePanel>
  );
}
