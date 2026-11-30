import type { NavKey } from './nav-items';

/** Original line icons for the five tabs. Decorative: the label carries meaning. */
const paths: Record<NavKey, string> = {
  // Ticket with side notches.
  book: 'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2.5a2.5 2.5 0 0 0 0 5V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2.5a2.5 2.5 0 0 0 0-5Z M14 6v12',
  // Suitcase.
  trips:
    'M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7 M5 7h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z M8 7v12 M16 7v12',
  // Generic aircraft, top view.
  fleet:
    'M12 3c.9 0 1.5.9 1.5 2v4.2l6.5 3.6v1.9l-6.5-1.9v3.8l2 1.6V20l-3.5-1-3.5 1v-1.8l2-1.6v-3.8L4 14.7v-1.9l6.5-3.6V5c0-1.1.6-2 1.5-2Z',
  // Dotted route between two pins.
  routes:
    'M6 20.5s-3.5-3.6-3.5-6a3.5 3.5 0 0 1 7 0c0 2.4-3.5 6-3.5 6Z M18 10.5s-3.5-3.6-3.5-6a3.5 3.5 0 0 1 7 0c0 2.4-3.5 6-3.5 6Z M9 18h2 M13 16l1.5-1.5 M16.5 12.5l.8-1',
  // Person.
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M4.5 20a7.5 7.5 0 0 1 15 0',
};

export function NavIcon({ name, active }: { name: NavKey; active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={24}
      height={24}
      aria-hidden="true"
      focusable="false"
      fill={active ? 'currentColor' : 'none'}
      fillOpacity={active ? 0.2 : undefined}
      stroke="currentColor"
      strokeWidth={active ? 2.25 : 1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
