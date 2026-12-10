import { capture } from './capture.js';
import { test, expect, chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';

async function login(page, doctor = false, alreadyOpen = false, timeout = 10000) {
  if (!alreadyOpen) await page.goto('/');
  await page.getByLabel('Email address').fill(doctor ? process.env.DEMO_DOCTOR_EMAIL : process.env.DEMO_EMAIL);
  await page.getByLabel('Password', { exact:true }).fill(doctor ? process.env.DEMO_DOCTOR_PASSWORD : process.env.DEMO_PASSWORD);
  await page.getByRole('button', { name:'Sign in', exact:true }).click();
  await expect(page.locator('.stat').last()).toContainText('4', { timeout });
}
async function axe(page) {
  await page.evaluate(() => Promise.all(document.getAnimations().filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity).map(animation => animation.finished.catch(() => {}))));
  const result = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  expect(result.violations.map(v => ({ id:v.id, nodes:v.nodes.map(n => ({ target:n.target, failure:n.failureSummary })) }))).toEqual([]);
}
for (const doctor of [false, true]) {
  test(`${doctor ? 'doctor' : 'patient'} sign-out confirms, cancels, traps focus, handles failure and blocks repeated requests`, async ({ page }) => {
    await login(page, doctor);
    let requests = 0, release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route('**/api/auth/logout', async route => {
      requests++;
      if (requests === 1) await route.fulfill({ status:503, contentType:'application/json', body:JSON.stringify({ error:'Temporary sign-out issue. Please try again.' }) });
      else { await gate; await route.continue(); }
    });
    const signout = page.getByRole('button', { name:'Sign out', exact:true });
    await signout.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading')).toHaveText('Signing out?');
    expect(requests).toBe(0);
    await expect(dialog.getByRole('button', { name:'Stay logged in' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(dialog.getByRole('button', { name:'Yes, sign out' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name:'Stay logged in' })).toBeFocused();
    await dialog.getByRole('button', { name:'Stay logged in' }).click();
    await expect(dialog).toHaveCount(0); await expect(signout).toBeFocused(); expect(requests).toBe(0);
    await signout.click(); await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0); await expect(signout).toBeFocused(); expect(requests).toBe(0);
    await signout.click();
    await dialog.getByRole('button', { name:'Yes, sign out' }).click();
    await expect(dialog.getByRole('alert')).toHaveText('Temporary sign-out issue. Please try again.');
    expect((await page.request.get('/api/auth/me')).status()).toBe(200);
    await dialog.getByRole('button', { name:'Yes, sign out' }).click();
    await expect(dialog.getByRole('button', { name:'Signing out…' })).toBeDisabled();
    await page.keyboard.press('Escape'); await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name:'Signing out…' }).dispatchEvent('click');
    expect(requests).toBe(2); release();
    await expect(page.getByRole('heading', { name:'Good to see you.' })).toBeVisible();
    expect((await page.request.get('/api/auth/me')).status()).toBe(401);
  });
}
test('dark theme persists; chart, forms and confirmation meet automated contrast checks', async ({ page }) => {
  await mkdir('../artifacts/screenshots', { recursive:true });
  await page.setViewportSize({ width:1440, height:1050 });
  await login(page);
  await page.getByRole('button', { name:'Switch to dark theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await expect(page.locator('.recharts-line').first()).toBeVisible();
  await axe(page);
  await capture(page, { path:'../artifacts/screenshots/07-dark-dashboard.png' });
  await page.getByRole('button', { name:'Add reading', exact:true }).click();
  await expect(page.getByRole('button', { name:'Save reading' })).toBeEnabled(); await axe(page);
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name:'Sign out', exact:true }).click(); await axe(page);
  await capture(page, { path:'../artifacts/screenshots/08-signout-confirmation.png' });
  await page.getByRole('button', { name:'Stay logged in' }).click();
  await page.reload(); await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await page.getByRole('button', { name:'Switch to light theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','light');
});
test('mobile navigation and doctor read-only view support both themes without overflow', async ({ page }) => {
  await page.setViewportSize({ width:390, height:844 });
  await login(page, true);
  await page.getByRole('button', { name:'Switch to dark theme' }).click();
  await page.getByRole('button', { name:'Open navigation' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('button', { name:'Sign out', exact:true })).toBeVisible();
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name:'Open navigation' })).toBeFocused();
  await expect(page.getByRole('button', { name:'Add reading', exact:true })).toHaveCount(0);
  await expect(page.locator('.slot-action')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await axe(page);
  await capture(page, { path:'../artifacts/screenshots/09-mobile-doctor-dark.png', fullPage:true });
});
test('WebGL-disabled reduced-motion fallback remains usable and system theme is respected', async ({ page }) => {
  const sceneRequests = []; page.on('request', request => { if (request.url().includes('scene-vendor') || request.url().includes('MeterScene-')) sceneRequests.push(request.url()); });
  await page.emulateMedia({ reducedMotion:'reduce', colorScheme:'dark' });
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) { return type.startsWith('webgl') ? null : original.call(this,type,...args); };
  });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await expect(page.getByTestId('webgl-fallback')).toBeVisible();
  await page.getByLabel('Password', { exact:true }).fill('not-submitted-password');
  await page.getByRole('button', { name:'Show password' }).click();
  await expect(page.getByLabel('Password', { exact:true })).toHaveAttribute('type','text');
  await page.getByRole('button', { name:'Hide password' }).click();
  await expect(page.getByLabel('Password', { exact:true })).toHaveAttribute('type','password');
  await login(page);
  await expect(page.getByTestId('webgl-fallback')).toBeVisible();
  await expect(page.getByTestId('meter-canvas')).toHaveCount(0);
  expect(sceneRequests).toEqual([]);
  const duration = await page.locator('.visual-spark').first().evaluate(el => parseFloat(getComputedStyle(el).animationDuration));
  expect(duration).toBeLessThanOrEqual(.00001);
  expect(await page.locator('.primary').first().evaluate(el => getComputedStyle(el, '::before').animationName)).toBe('none');
  expect(await page.locator('.gold-particles i').first().evaluate(el => getComputedStyle(el).animationName)).toBe('none');
  await expect(page.locator('.stat-number').first().locator('[aria-hidden=true]')).toHaveText(/^\d+\.\d$/);
  await page.getByRole('button', { name:'Sign out', exact:true }).click();
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('polished gold accents, shine, focus and responsive layouts remain accessible', async ({ page }) => {
  await page.goto('/');
  const signIn = page.getByRole('button', { name:'Sign in', exact:true });
  expect(await signIn.evaluate(el => getComputedStyle(el).backgroundImage)).toContain('rgb(255, 215, 0) 25%');
  expect(await signIn.evaluate(el => getComputedStyle(el, '::before').animationName)).toBe('gold-sweep');
  await page.getByLabel('Email address').focus();
  expect(await page.getByLabel('Email address').evaluate(el => getComputedStyle(el).outlineColor)).toBe('rgb(184, 134, 11)');
  await login(page, false, true);
  await expect(page.locator('.gold-particles i')).toHaveCount(8);
  expect(await page.locator('.hero h2').evaluate(el => getComputedStyle(el).color)).toBe('rgb(255, 215, 0)');
  expect(await page.locator('.nav-item.active').evaluate(el => getComputedStyle(el).backgroundImage)).toContain('rgb(255, 223, 0) 65%');
  expect(await page.locator('.progress-value').first().evaluate(el => getComputedStyle(el).stroke)).toBe('rgb(255, 215, 0)');
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height:950 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await axe(page);
});
test('lazy WebGL geometry renders and selected-day slot actions keep correct date and slot', async () => {
  test.setTimeout(120000);
  // Most workflow tests use the static fallback; exercise real software WebGL once to
  // avoid running many GPU compiler instances on the container-only test machine.
  const browser = await chromium.launch({ args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const errors = [];
  try {
  const page = await browser.newPage({ baseURL:'http://127.0.0.1:4173', viewport:{ width:1440,height:1050 }, reducedMotion:'reduce' });
  page.on('pageerror', error => errors.push(error.message));
  page.on('crash', () => errors.push('Browser page crashed'));
  await page.goto('/');
  await expect(page.getByTestId('meter-canvas').locator('canvas')).toBeVisible({ timeout:30000 });
  await expect.poll(() => page.getByTestId('meter-canvas').locator('canvas').evaluate(canvas => canvas.toDataURL().length), { timeout:30000 }).toBeGreaterThan(5000);
  await capture(page, { path:'../artifacts/screenshots/01-login.png', fullPage:true });
  // Software GPU compilation of the new reflective dashboard can block its first paint.
  await login(page, false, true, 30000);
  const rendered = () => page.getByTestId('meter-canvas').locator('canvas').evaluate(canvas => canvas.toDataURL().length);
  await expect.poll(rendered, { timeout:30000 }).toBeGreaterThan(5000);
  await capture(page, { path:'../artifacts/screenshots/02-dashboard.png', fullPage:true });
  await page.getByRole('button', { name:'Switch to dark theme' }).click();
  await expect.poll(rendered).toBeGreaterThan(5000);
  await capture(page, { path:'../artifacts/screenshots/07-dark-dashboard.png' });
  await page.getByRole('button', { name:'Switch to light theme' }).click();
  const date = new Date(); date.setUTCDate(date.getUTCDate() - 80); const selected = date.toISOString().slice(0,10);
  await page.getByLabel('Report date').fill(selected);
  await expect(page.locator('.daily-slots .completed')).toHaveCount(0);
  await page.locator('.slot-card').nth(2).getByRole('button', { name:'Add to journal' }).click();
  await expect(page.getByLabel('Date', { exact:true })).toHaveValue(selected);
  await expect(page.getByLabel('Time slot')).toHaveValue('after_lunch');
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name:'Previous month', exact:true }).click();
  await expect(page.locator('.period-caption')).toContainText('Previous month');
  await expect(page.locator('.daily-slots .completed')).toHaveCount(0);
  expect(errors).toEqual([]);
  } catch (error) { console.error('WebGL browser errors:', errors); throw error; }
  finally { await browser.close(); }
});
