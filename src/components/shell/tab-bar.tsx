'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { useI18n } from '@/i18n/i18n-provider';

import { NavIcon } from './nav-icon';
import { isActivePath, navItems } from './nav-items';

/**
 * Mobile bottom tab bar (hidden from md up, where TopNav takes over).
 * Active tab: aria-current, filled icon, bold label and a stitch underline,
 * so the state never depends on colour alone.
 */
export function TabBar() {
  const pathname = usePathname();
  const { t } = useI18n();

  return (
    <nav
      aria-label={t.nav.label}
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface-raised/95 backdrop-blur-sm md:hidden"
    >
      <ul className="mx-auto flex max-w-xl items-stretch justify-between px-1">
        {navItems.map((item) => {
          const active = isActivePath(pathname, item.href);
          return (
            <li key={item.key} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`group flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-control px-1 pt-1.5 pb-1 text-small transition-colors duration-200 ${
                  active ? 'font-semibold text-primary' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <NavIcon name={item.key} active={active} />
                <span className="leading-tight">{t.nav[item.key]}</span>
                <span
                  aria-hidden="true"
                  className={`stitch-line mt-0.5 w-6 text-thread transition-opacity duration-200 ${
                    active ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
