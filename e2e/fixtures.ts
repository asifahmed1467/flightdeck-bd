import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page } from '@playwright/test';

interface Guard {
  /** Requests the browser tried to make outside the app under test. */
  external: string[];
  /** API responses that did not come from the mock service worker. */
  unmocked: string[];
  pageErrors: string[];
}

export const test = base.extend<{ guard: Guard }>({
  guard: [
    async ({ page, context, baseURL }, use) => {
      const guard: Guard = { external: [], unmocked: [], pageErrors: [] };
      const origin = new URL(baseURL ?? '').origin;
      await context.route(
        (url) => url.origin !== origin && url.protocol.startsWith('http'),
        async (route) => {
          guard.external.push(route.request().url());
          await route.abort();
        },
      );
      page.on('pageerror', (error) => guard.pageErrors.push(error.message));
      page.on('response', (response) => {
        if (new URL(response.url()).pathname.startsWith('/api/') && !response.fromServiceWorker()) {
          guard.unmocked.push(response.url());
        }
      });
      await use(guard);
      expect(guard).toEqual({ external: [], unmocked: [], pageErrors: [] });
    },
    { auto: true },
  ],
});

export { expect };

export async function expectNoAxeViolations(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target.join(' ')) }))).toEqual([]);
}

/** No element may push the page wider than the screen. */
export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}
