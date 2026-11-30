'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { useI18n } from '@/i18n/i18n-provider';

import { NavIcon } from './nav-icon';
import { isActivePath, navItems } from './nav-items';

/** Desktop navigation in the header (md and up). Same active cues as TabBar. */
export function TopNav() {
  const pathname = usePathname();
  const { t } = useI18n();

  return (
    <nav aria-label={t.nav.label} className="hidden md:block">
      <ul className="flex items-center gap-1">
        {navItems.map((item) => {
          const active = isActivePath(pathname, item.href);
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-11 items-center gap-2 rounded-control px-3 transition-colors duration-200 ${
                  active
                    ? 'bg-surface-sunken font-semibold text-primary'
                    : 'text-ink-muted hover:bg-surface-sunken hover:text-ink'
                }`}
              >
                <NavIcon name={item.key} active={active} />
                <span>{t.nav[item.key]}</span>
                {active ? (
                  <span aria-hidden="true" className="stitch-line absolute inset-x-3 bottom-1 text-thread" />
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
