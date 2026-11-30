/** Phase 1 gate: sign up -> log in -> Book, on phones, with and without WebGL. */
import type { Page } from '@playwright/test';

import { expect, expectNoAxeViolations, expectNoSidewaysScroll, test } from './fixtures';

const account = { name: 'Rina Akter', email: 'rina@example.com', password: 'delta-green-42' };

const submit = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function fillSignup(page: Page, email = account.email) {
  await page.getByLabel('Full name (in English)').fill(account.name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
}

async function fillLogin(page: Page, email: string, password: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
}

/** The hero settles on the tier this browser can do; screenshots go to the test output. */
async function expectHero(page: Page, webgl: boolean) {
  const hero = page.getByTestId('hero');
  if (webgl) {
    await expect(hero).toHaveAttribute('data-scene', '3d', { timeout: 45_000 });
    await expect(hero.locator('canvas')).toHaveCount(1);
  } else {
    await expect(hero).toHaveAttribute('data-tier', 'fallback');
    await expect(hero).toHaveAttribute('data-scene', '2d');
    await expect(hero.locator('canvas')).toHaveCount(0);
  }
}

test('sign up, log out, log in and land on Book', async ({ page }, testInfo) => {
  const webgl = testInfo.project.metadata['webgl'] === true;

  await page.goto('/signup');
  // The form works straight away, whatever the 3D hero is doing.
  await fillSignup(page);
  await expectHero(page, webgl);
  await expectNoSidewaysScroll(page);
  await testInfo.attach('signup', { body: await page.screenshot(), contentType: 'image/png' });

  await submit(page, 'Create account').click();
  await expect(page.getByTestId('auth-success')).toContainText(account.name);
  await expect(page).toHaveURL(/\/book$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Book a flight' })).toBeVisible();

  const tabs = page.getByRole('navigation', { name: 'Main' });
  await tabs.getByRole('link', { name: 'Profile' }).click();
  await expect(page.getByTestId('account')).toContainText(account.email);
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'You are not signed in' })).toBeVisible();

  await page.getByRole('main').getByRole('link', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await fillLogin(page, account.email, account.password);
  await submit(page, 'Log in').click();
  await expect(page).toHaveURL(/\/book$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Book a flight' })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await testInfo.attach('book', { body: await page.screenshot(), contentType: 'image/png' });

  await tabs.getByRole('link', { name: 'Profile' }).click();
  await expect(page.getByTestId('account')).toContainText(account.name);
  // The session survives a reload.
  await page.reload();
  await expect(page.getByTestId('account')).toContainText(account.email);
});

test('Book is public', async ({ page }) => {
  await page.goto('/book');
  await expect(page).toHaveURL(/\/book$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Book a flight' })).toBeVisible();
});

test("shows field errors in the reader's language and moves focus", async ({ page }) => {
  await page.goto('/signup');
  await submit(page, 'Create account').click();
  const name = page.getByLabel('Full name (in English)');
  await expect(name).toBeFocused();
  await expect(name).toHaveAccessibleDescription(/Enter your name\./);
  await expect(page.getByText('Enter your email address.')).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill('short');
  await submit(page, 'Create account').click();
  await expect(page.getByText('Use at least 8 characters.')).toBeVisible();
  await expectNoAxeViolations(page);

  await page.getByRole('button', { name: 'বাংলা' }).click();
  await expect(page.getByText('আপনার নাম লিখুন।')).toBeVisible();
  await expect(page.getByText('অন্তত ৮টি অক্ষর দিন।')).toBeVisible();
  await expectNoSidewaysScroll(page);
  await expectNoAxeViolations(page);
});

test('designed states: duplicate email, wrong password and rate limit', async ({ page }) => {
  await page.goto('/signup');
  await fillSignup(page, 'demo@example.com');
  await submit(page, 'Create account').click();
  const alert = page.getByRole('main').getByRole('alert');
  await expect(alert).toContainText('You already have an account');
  await expectNoAxeViolations(page);
  await alert.getByRole('link', { name: 'Go to log in' }).click();

  await fillLogin(page, 'demo@example.com', 'not-the-password');
  await submit(page, 'Log in').click();
  await expect(alert).toContainText('The email or password is incorrect.');

  await fillLogin(page, 'ratelimited@example.com', 'anything-at-all');
  await submit(page, 'Log in').click();
  await expect(alert).toContainText(/Try again in \d+ seconds\./);
  await expect(submit(page, 'Log in')).toBeDisabled();
  await expectNoAxeViolations(page);
});

test('designed states: loading, server error and offline', async ({ page, context }) => {
  await page.goto('/login');
  await fillLogin(page, 'demo@example.com', 'nokshi-demo-1');
  // A first request starts the mock worker, which exposes its controls.
  await submit(page, 'Log in').click();
  await expect(page).toHaveURL(/\/book$/);

  await page.goto('/login');
  await fillLogin(page, 'demo@example.com', 'wrong-password');
  await submit(page, 'Log in').click();
  const alert = page.getByRole('main').getByRole('alert');
  await expect(alert).toBeVisible();
  await page.evaluate(() => {
    window.__nokshiMocks?.setScenario({ delayMs: 1500, error: 'UPSTREAM_UNAVAILABLE' });
  });
  await submit(page, 'Log in').click();
  await expect(submit(page, 'Logging in…')).toBeDisabled();
  await expect(page.getByText('Checking your details')).toBeVisible();
  await expect(alert).toContainText('We could not reach our service');
  await expect(alert).toContainText('Reference:');
  await page.evaluate(() => {
    window.__nokshiMocks?.setScenario({});
  });

  await context.setOffline(true);
  await submit(page, 'Log in').click();
  await expect(alert).toContainText('You are offline');
  await expect(page.getByLabel('Email')).toHaveValue('demo@example.com');
  await expectNoAxeViolations(page);
  await context.setOffline(false);
});

test('has no axe violations on the Phase 1 screens', async ({ page }) => {
  await page.goto('/signup');
  await expect(submit(page, 'Create account')).toBeEnabled();
  await expectNoAxeViolations(page);

  await page.goto('/login');
  await expect(submit(page, 'Log in')).toBeEnabled();
  await expectNoAxeViolations(page);

  await page.goto('/profile');
  await expect(page.getByRole('heading', { name: 'You are not signed in' })).toBeVisible();
  await expectNoAxeViolations(page);

  await page.goto('/login');
  await fillLogin(page, 'demo@example.com', 'nokshi-demo-1');
  await submit(page, 'Log in').click();
  await expect(page).toHaveURL(/\/book$/);
  await expectNoAxeViolations(page);

  await page.goto('/profile');
  await expect(page.getByTestId('account')).toBeVisible();
  await expectNoAxeViolations(page);
});

test('a lost WebGL context swaps to the 2.5D hero without a reload', async ({ page }, testInfo) => {
  test.skip(testInfo.project.metadata['webgl'] !== true, 'needs WebGL');
  // Report a hardware GPU so the animated scene is exercised too (elsewhere the
  // headless software renderer gets still frames).
  await page.addInitScript(() => {
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const original = WebGL2RenderingContext.prototype.getParameter;
    WebGL2RenderingContext.prototype.getParameter = function (name) {
      const renderer = name === 0x9246 || name === 0x1f01;
      return renderer ? 'Test GPU' : (original.call(this, name) as unknown);
    };
  });
  await page.goto('/login');
  await page.getByLabel('Email').fill('kept@example.com');
  await expectHero(page, true);
  await page
    .getByTestId('hero')
    .locator('canvas')
    .evaluate((canvas: HTMLCanvasElement) => {
      canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
    });
  await expectHero(page, false);
  // The same document: what was typed is still there.
  await expect(page.getByLabel('Email')).toHaveValue('kept@example.com');
});

test('reduced motion still shows the hero and a working form', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login');
  await expectHero(page, testInfo.project.metadata['webgl'] === true);
  await expect(page.getByRole('button', { name: 'Tilt to look around' })).toHaveCount(0);
  await expect(submit(page, 'Log in')).toBeEnabled();
});
