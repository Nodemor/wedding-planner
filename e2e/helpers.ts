import { expect, type Browser, type Page } from '@playwright/test';

/** Opens a separate browser session signed in as one of the demo accounts. */
export async function signedIn(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/signin');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('wedding-demo');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).not.toHaveURL(/signin/);
  return page;
}

/** Creates a couple with a plan for the date and returns their page and the plan's id. */
export async function newCouple(browser: Browser, name: string, weddingDate: string): Promise<{ page: Page; weddingId: string }> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/signup?next=/plan/new');
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('Email').fill(`${name.toLowerCase().replace(/\W+/g, '-')}-${Date.now()}@example.test`);
  await page.getByLabel('Password').fill('a long password');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByLabel('Names on the plan').fill(name);
  await page.getByLabel('Wedding date').fill(weddingDate);
  await page.getByLabel('Guests').fill('150');
  await page.getByRole('button', { name: 'Open our plan' }).click();
  await expect(page).toHaveURL(/\/plan\/[0-9a-f-]{36}/);
  return { page, weddingId: page.url().match(/[0-9a-f-]{36}/)![0] };
}

/** A date about `months` ahead, on day `day`, as YYYY-MM-DD. */
export function dayAhead(months: number, day: number): string {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, day)).toISOString().slice(0, 10);
}
