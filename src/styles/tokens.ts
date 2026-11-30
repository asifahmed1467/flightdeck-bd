import type { Brand, BrandColors } from '@/config/brand';

/** Converts camelCase to kebab-case (`primaryStrong` -> `primary-strong`). */
function kebab(key: string): string {
  return key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

/**
 * CSS custom properties derived from the brand config. They are set on
 * <html> by the root layout and mapped to Tailwind utilities in
 * src/styles/globals.css (`bg-primary`, `text-ink`, ...).
 */
export function brandCssVars(b: Brand): Record<`--${string}`, string> {
  const vars: Record<`--${string}`, string> = {};
  const colors: Readonly<Record<keyof BrandColors, string>> = b.colors;
  for (const key of Object.keys(colors) as (keyof BrandColors)[]) {
    vars[`--brand-${kebab(key)}`] = colors[key];
  }
  vars['--brand-stitch'] = `${b.pattern.stitch}px`;
  vars['--brand-stitch-gap'] = `${b.pattern.gap}px`;
  vars['--brand-stitch-weight'] = `${b.pattern.weight}px`;
  vars['--brand-radius-control'] = `${b.radius.control}px`;
  vars['--brand-radius-card'] = `${b.radius.card}px`;
  return vars;
}
