import { test, expect, chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

test('capture the complete golden UI gallery with loaded reflective 3D and synthetic readings', async () => {
  test.setTimeout(360000);
  await mkdir('../artifacts/screenshots', { recursive:true });
  const browser = await chromium.launch({ args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const errors = [];
  try {
    const page = await browser.newPage({ baseURL:'http://127.0.0.1:4173', viewport:{ width:1536,height:1024 }, reducedMotion:'reduce' });
    page.on('pageerror', error => errors.push(error.message));
    page.on('crash', () => errors.push('Browser page crashed'));
    const settle = async () => {
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(document.getAnimations().filter(a => a.effect?.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => {})));
      });
    };
    const sceneReady = async () => {
      const canvas = page.getByTestId('meter-canvas').locator('canvas');
      await expect(canvas).toBeVisible({ timeout:45000 });
      await expect.poll(() => canvas.evaluate(el => el.toDataURL().length), { timeout:45000 }).toBeGreaterThan(5000);
      await settle();
    };
    const shot = async (name, fullPage = false, resetScroll = true) => {
      await page.evaluate(reset => { document.activeElement?.blur?.(); if (reset) window.scrollTo(0,0); }, resetScroll);
      await settle();
      await page.screenshot({ path:`../artifacts/screenshots/${name}.png`, fullPage });
    };
    const closeDialog = async () => { await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0); };
    const login = async (doctor = false) => {
      await expect(page.getByRole('heading', { name:'Good to see you.' })).toBeVisible();
      await page.getByLabel('Email address').fill(doctor ? process.env.DEMO_DOCTOR_EMAIL : process.env.DEMO_EMAIL);
      await page.getByLabel('Password', { exact:true }).fill(doctor ? process.env.DEMO_DOCTOR_PASSWORD : process.env.DEMO_PASSWORD);
      await page.getByRole('button', { name:'Sign in', exact:true }).click();
      await expect(page.locator('.stat').last()).toContainText('4', { timeout:45000 });
      await expect(page.locator('.recharts-line').first()).toBeVisible();
      await sceneReady();
    };
    await page.goto('/');
    expect(await page.getByRole('button', { name:'Sign in', exact:true }).evaluate(el => getComputedStyle(el).backgroundImage)).toContain('rgb(255, 215, 0) 25%');
    await sceneReady();
    await shot('01-login', true);
    await page.getByRole('button', { name:'Create an account', exact:true }).click();
    await expect(page.getByRole('heading', { name:'Start your journal' })).toBeVisible();
    await shot('10-registration', true);
    await page.getByRole('button', { name:'Sign in', exact:true }).click();
    await expect(page.getByRole('heading', { name:'Good to see you.' })).toBeVisible();
    await login();
    await shot('02-dashboard', true);
    await shot('17-daily-report');
    await page.emulateMedia({ reducedMotion:'no-preference' });
    // Start a fresh document with this preference so Motion initializes consistently.
    await page.reload();
    await expect(page.locator('.stat').last()).toContainText('4', { timeout:45000 });
    await sceneReady();
    await expect(page.locator('.healthcare-visual')).toHaveAttribute('data-motion','true');
    await expect.poll(() => page.locator('.primary').first().evaluate(el => getComputedStyle(el,'::before').animationName)).toBe('gold-sweep');
    // Observe different rendered frames before taking a still of the active animation.
    const frame = () => page.getByTestId('meter-canvas').locator('canvas').evaluate(el => el.toDataURL());
    const initialFrame = await frame();
    await expect.poll(frame, { timeout:15000 }).not.toBe(initialFrame);
    await shot('15-golden-3d-dashboard');
    await page.emulateMedia({ reducedMotion:'reduce' });
    await page.reload();
    await expect(page.locator('.stat').last()).toContainText('4', { timeout:45000 });
    await sceneReady();
    await page.getByRole('button', { name:'Month to date', exact:true }).click();
    await expect(page.locator('.period-caption')).toContainText('Month to date');
    await expect.poll(async () => parseInt(await page.locator('.stat').last().locator('p').textContent(),10)).toBeGreaterThan(4);
    await shot('16-month-to-date');
    await page.getByRole('button', { name:'Previous month', exact:true }).click();
    await expect(page.locator('.period-caption')).toContainText('Previous month');
    await expect.poll(async () => parseInt(await page.locator('.stat').last().locator('p').textContent(),10)).toBeGreaterThan(4);
    await shot('03-previous-month', true);
    await page.getByRole('button', { name:'Add reading', exact:true }).click();
    await expect(page.getByRole('button', { name:'Save reading' })).toBeEnabled();
    await shot('12-add-reading');
    await page.getByLabel('Glucose (mg/dl)').fill('123');
    await page.getByRole('button', { name:'Save reading' }).click();
    await expect(page.getByRole('alert')).toHaveText('You can add only 4 readings per day.');
    await shot('04-validation');
    await closeDialog();
    await page.getByRole('button', { name:'Daily', exact:true }).click();
    await expect(page.locator('.stat').last()).toContainText('4');
    await page.locator('.slot-action').first().click();
    await expect(page.getByRole('button', { name:'Save reading' })).toBeEnabled();
    await expect(page.getByLabel('Glucose (mg/dl)')).toHaveValue(/\d+/);
    await shot('13-edit-reading');
    await closeDialog();
    await page.getByRole('link', { name:'Reading journal', exact:true }).click();
    await expect(page.locator('#journal tbody tr')).toHaveCount(10);
    await shot('11-reading-journal', false, false);
    // Open confirmation only; no demo entry is actually deleted or edited.
    await page.getByRole('button', { name:/^Delete reading \d/ }).first().click();
    await expect(page.getByRole('heading', { name:'Delete this reading?' })).toBeVisible();
    await shot('14-delete-confirmation');
    await closeDialog();
    await page.getByRole('link', { name:'Overview', exact:true }).click();
    await sceneReady();
    await page.getByRole('button', { name:'Switch to dark theme' }).click();
    await sceneReady();
    await shot('07-dark-dashboard');
    await page.getByRole('button', { name:'Sign out', exact:true }).click();
    await shot('08-signout-confirmation');
    await closeDialog();
    await page.getByRole('button', { name:'Switch to light theme' }).click();
    await page.setViewportSize({ width:412,height:915 });
    await sceneReady();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await shot('05-mobile', true);
    await page.setViewportSize({ width:1536,height:1024 });
    await page.getByRole('button', { name:'Sign out', exact:true }).click();
    await page.getByRole('button', { name:'Yes, sign out', exact:true }).click();
    await expect(page.getByRole('heading', { name:'Good to see you.' })).toBeVisible();
    await login(true);
    await expect(page.getByLabel('Assigned patient')).toHaveValue(/.+/);
    await expect(page.getByRole('button', { name:'Add reading', exact:true })).toHaveCount(0);
    await shot('06-doctor', true);
    await page.getByRole('button', { name:'Switch to dark theme' }).click();
    await page.setViewportSize({ width:412,height:915 });
    await sceneReady();
    await shot('09-mobile-doctor-dark', true);
    expect(errors).toEqual([]);
  } catch (error) { console.error('Gallery browser errors:',errors); throw error; }
  finally { await browser.close(); }
});
