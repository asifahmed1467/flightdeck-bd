import type { Metadata } from 'next';

import { AuthForm } from '@/features/auth/auth-form';
import { getI18n } from '@/i18n/get-locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.auth.login.title };
}

export default function LoginPage() {
  return <AuthForm key="login" mode="login" />;
}
