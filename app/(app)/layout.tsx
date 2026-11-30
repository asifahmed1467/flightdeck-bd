import type { ReactNode } from 'react';

import { AppShell } from '@/components/shell/app-shell';
import { getI18n } from '@/i18n/get-locale';

export default async function AppLayout({ children }: Readonly<{ children: ReactNode }>) {
  const { locale, t } = await getI18n();
  return (
    <AppShell locale={locale} t={t}>
      {children}
    </AppShell>
  );
}
