import { rmSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// The suite runs against a production build, on its own ports and its own throwaway database,
// so it can run while `npm run dev` is open and never touches your data.
const API_PORT = 4100;
const WEB_PORT = 3100;
const DATA_DIR = path.resolve('.e2e-data');
// Workers load this file too; only the main process, before the servers start, may clear the data.
if (process.env.TEST_WORKER_INDEX === undefined) rmSync(DATA_DIR, { recursive: true, force: true });

export default defineConfig({
  testDir: './e2e',
  workers: 3,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    actionTimeout: 15_000,
    trace: 'retain-on-failure',
    // The Chrome that is already installed. Nothing to download.
    channel: 'chrome',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'phone', testMatch: /public\.spec/, use: { ...devices['Pixel 7'], channel: 'chrome' } },
  ],
  webServer: [
    {
      command: 'npx tsx src/index.ts',
      cwd: 'apps/api',
      env: { API_PORT: String(API_PORT), DATA_DIR, DATABASE_URL: '', SUPABASE_URL: '' },
      url: `http://localhost:${API_PORT}/api/health`,
      timeout: 60_000,
    },
    {
      command: `npx next build && npx next start --port ${WEB_PORT}`,
      cwd: 'apps/web',
      env: { API_INTERNAL_URL: `http://localhost:${API_PORT}/api/v1` },
      url: `http://localhost:${WEB_PORT}`,
      timeout: 180_000,
    },
  ],
});
