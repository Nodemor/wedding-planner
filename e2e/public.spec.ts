import { expect, test } from '@playwright/test';

test('home: pick a date and see who is free', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('From Nekath to homecoming, your whole wedding in one plan.');
  const desk = page.getByRole('region', { name: 'When is the wedding?' });
  await desk.getByRole('button', { name: 'Next month' }).click();
  await desk.locator('[data-date$="-15"]').click();
  await desk.getByRole('link', { name: /^Venues and Hotels/ }).click();
  await expect(page).toHaveURL(/\/vendors\?.*date=\d{4}-\d{2}-15/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('vendors: search by name, open one, asked to sign up before booking', async ({ page }) => {
  await page.goto('/vendors');
  await page.getByLabel('Name or style').fill('Bay Beats');
  await page.getByLabel('Name or style').press('Enter');
  await expect(page).toHaveURL(/q=Bay/);
  await page.getByRole('link', { name: /Bay Beats/ }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bay Beats');
  await expect(page.getByText('Sound system').first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Create an account to request' })).toHaveAttribute('href', /\/signup\?next=/);
});

test('no page scrolls sideways, and unknown addresses say so', async ({ page }) => {
  for (const path of ['/', '/vendors', '/vendors/palm-shore-banquets', '/packages', '/signin', '/signup']) {
    await page.goto(path);
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(extra, path).toBeLessThanOrEqual(0);
  }
  expect((await page.goto('/vendors/nobody-here'))!.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('workspaces are closed to visitors', async ({ page }) => {
  for (const path of ['/plan', '/studio', '/admin', '/admin/people', '/account']) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/signin/);
  }
});
