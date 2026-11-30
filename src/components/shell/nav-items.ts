export const navItems = [
  { key: 'book', href: '/book' },
  { key: 'trips', href: '/trips' },
  { key: 'fleet', href: '/fleet' },
  { key: 'routes', href: '/routes' },
  { key: 'profile', href: '/profile' },
] as const;

export type NavKey = (typeof navItems)[number]['key'];

/** A tab is active on its own path and on any nested path (`/book/results`). */
export function isActivePath(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}
