import { capture } from './capture.js';
import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';

test('browser registration, validation, CRUD, reports, logout and user isolation', async ({ page, browser }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  const email = `browser-${Date.now()}@example.com`;
  await page.goto('/');
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('Your name').fill('Browser User');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('browser-test-password');
  await page.getByRole('button', { name: /Create account/ }).click();
  await expect(page.getByRole('heading', { name: 'Hello, Browser.' })).toBeVisible();
  await expect(page.getByText('No readings for this period.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Add reading', exact: true }).click();
  await expect(page.getByLabel('Glucose (mg/dl)')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Add reading', exact: true })).toBeFocused();
  let releaseAvailability;
  const availability = new Promise(resolve => { releaseAvailability = resolve; });
  await page.route('**/api/readings?from=**', async route => { await availability; await route.continue(); });
  try {
    await page.getByRole('button', { name: 'Add reading', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Save reading' })).toBeDisabled();
    await expect(page.getByText('Checking available slots…')).toBeVisible();
  } finally { releaseAvailability(); }
  await expect(page.getByRole('button', { name: 'Save reading' })).toBeEnabled();
  await page.unroute('**/api/readings?from=**');
  await page.getByRole('button', { name: 'Save reading' }).click();
  await expect(page.getByRole('alert')).toHaveText('Please enter a glucose value.');
  await page.getByLabel('Glucose (mg/dl)').fill('123.5');
  await page.getByRole('button', { name: 'Save reading' }).click();
  await expect(page.getByRole('alert')).toHaveText('Value must be between 40 and 600 mg/dl.');
  await page.getByLabel('Glucose (mg/dl)').fill('123');
  await page.getByLabel('Notes (optional)').fill('Browser integration reading <script>window.__xss=true</script>');
  await page.getByRole('button', { name: 'Save reading' }).click();
  await expect(page.locator('tbody')).toContainText('Browser integration reading');
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  for (const period of ['Daily', 'Month to date']) {
    await page.getByRole('button', { name: period, exact: true }).click();
    await expect(page.getByRole('button', { name: period, exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.stat').first()).toContainText('123.0');
  }
  await page.getByRole('button', { name: 'Previous month', exact: true }).click();
  await expect(page.getByText('No readings for this period.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Daily', exact: true }).click();
  await page.getByRole('button', { name: 'Edit reading 123', exact: true }).click();
  await page.getByLabel('Glucose (mg/dl)').fill('135');
  await page.getByRole('button', { name: 'Save reading' }).click();
  await expect(page.locator('tbody')).toContainText('135');
  await expect(page.locator('.stat').first()).toContainText('135.0');
  const other = await browser.newContext(); const otherPage = await other.newPage();
  await otherPage.goto('/');
  await otherPage.getByRole('button', { name: 'Create an account' }).click();
  await otherPage.getByLabel('Your name').fill('Other User');
  await otherPage.getByLabel('Email address').fill(`other-${email}`);
  await otherPage.getByLabel('Password', { exact: true }).fill('browser-test-password');
  await otherPage.getByRole('button', { name: /Create account/ }).click();
  await expect(otherPage.getByRole('heading', { name: 'Hello, Other.' })).toBeVisible();
  await expect(otherPage.getByText('No readings here yet. Add your first one to begin.')).toBeVisible();
  await expect(otherPage.getByText('Browser integration reading', { exact: false })).toHaveCount(0);
  await other.close();
  await page.getByRole('button', { name: 'Delete reading 135', exact: true }).click();
  await page.route('**/api/readings/*', async route => {
    if (route.request().method() === 'DELETE') await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Temporary delete failure' }) });
    else await route.continue();
  });
  await page.getByRole('button', { name: 'Delete reading', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('Temporary delete failure');
  await page.unroute('**/api/readings/*');
  await page.getByRole('button', { name: 'Delete reading', exact: true }).click();
  await expect(page.getByText('No readings here yet. Add your first one to begin.')).toBeVisible();
  if (await page.getByRole('button', { name: 'Open navigation' }).isVisible()) await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByRole('button', { name: 'Yes, sign out', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Good to see you.' })).toBeVisible();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('browser-test-password');
  await page.getByRole('button', { name: /Sign in/ }).click();
  await expect(page.getByRole('heading', { name: 'Hello, Browser.' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('seeded journal, monthly Recharts chart, pagination, mobile and doctor reports; capture real screenshots', async ({ page }) => {
  await mkdir('../artifacts/screenshots', { recursive: true });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Good to see you.' })).toBeVisible();
  await capture(page, { path: '../artifacts/screenshots/01-login.png', fullPage: true });
  await page.getByLabel('Email address').fill(process.env.DEMO_EMAIL);
  await page.getByLabel('Password', { exact: true }).fill(process.env.DEMO_PASSWORD);
  await page.getByRole('button', { name: /Sign in/ }).click();
  await expect(page.getByRole('heading', { name: 'Hello, Demo.' })).toBeVisible();
  await expect(page.locator('.stat').last()).toContainText('4');
  await expect(page.locator('.recharts-line').first()).toBeVisible();
  await capture(page, { path: '../artifacts/screenshots/02-dashboard.png', fullPage: true });
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.locator('.pagination')).toContainText('11–20 of 180');
  await page.getByRole('button', { name: 'Previous', exact: true }).click();
  await expect(page.locator('.pagination')).toContainText('1–10 of 180');
  await page.getByRole('button', { name: 'Previous month', exact: true }).click();
  await expect.poll(async () => Number.parseInt(await page.locator('.stat').last().locator('p').textContent(), 10)).toBeGreaterThan(0);
  await expect(page.locator('.period-caption')).toContainText('Previous month');
  await capture(page, { path: '../artifacts/screenshots/03-previous-month.png', fullPage: true });
  await page.getByRole('button', { name: 'Add reading', exact: true }).click();
  await page.getByLabel('Glucose (mg/dl)').fill('123');
  await page.getByRole('button', { name: 'Save reading' }).click();
  await expect(page.getByRole('alert')).toHaveText('You can add only 4 readings per day.');
  await capture(page, { path: '../artifacts/screenshots/04-validation.png' });
  await page.getByRole('button', { name: 'Close form' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Add reading', exact: true })).toBeVisible();
  await expect(page.locator('.recharts-line').first()).toBeVisible();
  const mobileLayout = await page.evaluate(() => ({ width: innerWidth, document: document.documentElement.scrollWidth,
    overflow: [...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1).map(el => ({ tag: el.tagName, class: el.className?.baseVal ?? el.className, right: el.getBoundingClientRect().right })).slice(0, 20) }));
  expect(mobileLayout.document, JSON.stringify(mobileLayout)).toBeLessThanOrEqual(mobileLayout.width);
  await capture(page, { path: '../artifacts/screenshots/05-mobile.png', fullPage: true });
  if (await page.getByRole('button', { name: 'Open navigation' }).isVisible()) await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByRole('button', { name: 'Yes, sign out', exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.getByLabel('Email address').fill(process.env.DEMO_DOCTOR_EMAIL);
  await page.getByLabel('Password', { exact: true }).fill(process.env.DEMO_DOCTOR_PASSWORD);
  await page.getByRole('button', { name: /Sign in/ }).click();
  await expect(page.getByText('Doctor · reports only')).toBeVisible();
  await expect(page.getByLabel('Assigned patient')).toHaveValue(/.+/);
  await expect(page.locator('.stat').last()).toContainText('4');
  await expect(page.getByRole('button', { name: 'Add reading', exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Reading journal' })).toHaveCount(0);
  await capture(page, { path: '../artifacts/screenshots/06-doctor.png', fullPage: true });
});

test('WCAG A/AA automated checks cover login, dashboard and reading dialog', async ({ page }) => {
  await page.goto('/');
  const scan = async () => {
    // Measure the settled UI rather than a translucent entry-animation frame.
    await page.evaluate(() => Promise.all(document.getAnimations().filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity).map(animation => animation.finished.catch(() => {}))));
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.map(n => ({ target: n.target, summary: n.failureSummary })) }))).toEqual([]);
  };
  await scan();
  await page.getByLabel('Email address').fill(process.env.DEMO_EMAIL);
  await page.getByLabel('Password', { exact: true }).fill(process.env.DEMO_PASSWORD);
  await page.getByRole('button', { name: /Sign in/ }).click();
  await expect(page.locator('.recharts-line').first()).toBeVisible();
  await scan();
  await page.getByRole('button', { name: 'Add reading', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save reading' })).toBeEnabled();
  await scan();
});

test('India date default is correct after local midnight and does not depend on browser timezone', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-08-15T18:35:00Z') });
  await page.goto('/');
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('Your name').fill('India Calendar');
  await page.getByLabel('Email address').fill(`india-${Date.now()}@example.com`);
  await page.getByLabel('Password', { exact: true }).fill('india-calendar-password');
  await page.getByRole('button', { name: /Create account/ }).click();
  await expect(page.getByRole('heading', { name: 'Hello, India.' })).toBeVisible();
  await expect(page.getByLabel('Report date')).toHaveValue('2025-08-16');
  await page.getByRole('button', { name: 'Add reading', exact: true }).click();
  await expect(page.getByLabel('Date', { exact: true })).toHaveValue('2025-08-16');
});
