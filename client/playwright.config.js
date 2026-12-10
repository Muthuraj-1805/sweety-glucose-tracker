import { defineConfig } from '@playwright/test';
export default defineConfig({ testDir: './e2e', workers: 1, retries: 0, timeout: 90000, expect: { timeout: 10000 }, use: { baseURL: 'http://127.0.0.1:4173', headless: true, trace: 'retain-on-failure', launchOptions: { args: ['--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } } });
