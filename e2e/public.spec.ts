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

test('home: "Check your date" brings the calendar fully into view', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Check your date' }).click();
  const card = page.locator('[data-desk-card]');
  await expect.poll(async () => Math.abs((await page.locator('#date').boundingBox())!.y)).toBeLessThan(4);
  await expect.poll(() => card.evaluate((el) => Number(getComputedStyle(el).opacity))).toBeGreaterThan(0.99);
  await expect(page.getByRole('heading', { name: 'When is the wedding?' })).toBeInViewport();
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

test('the chat assistant finds vendors and opens one', async ({ page }) => {
  await page.goto('/packages');
  await page.getByRole('button', { name: 'Ask Samanali' }).click();
  const chat = page.getByRole('dialog', { name: 'Chat with Samanali' });
  await chat.getByRole('button', { name: 'Photographers in Matara' }).click();
  const vendor = chat.locator('a[href^="/vendors/"]').first();
  await expect(vendor).toBeVisible();
  await chat.getByLabel('Your question').fill('How does booking work?');
  await chat.getByLabel('Your question').press('Enter');
  await expect(chat.getByText(/24 hours/)).toBeVisible();
  await vendor.click();
  await expect(page).toHaveURL(/\/vendors\/.+/);
});

test('no page scrolls sideways or breaks the security policy, and unknown addresses say so', async ({ page }) => {
  const blocked: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy/i.test(m.text())) blocked.push(m.text());
  });
  for (const path of ['/', '/vendors', '/vendors/palm-shore-banquets', '/packages', '/credits', '/signin', '/signup', '/forgot-password']) {
    await page.goto(path);
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(extra, path).toBeLessThanOrEqual(0);
  }
  for (const path of ['/vendors/nobody-here', '/nothing-here']) {
    expect((await page.goto(path))!.status(), path).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
  expect(blocked).toEqual([]);
});

test('workspaces are closed to visitors', async ({ page }) => {
  for (const path of ['/plan', '/studio', '/admin', '/admin/people', '/account']) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/signin/);
  }
});
