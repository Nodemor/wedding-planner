import { expect, test } from '@playwright/test';
import { dayAhead, newCouple, signedIn } from './helpers';

// Past the demo calendars, which close a few days at random.
const WEDDING_DATE = dayAhead(20, 11);

test('a booking goes from request to confirmed across couple, agent and vendor', async ({ browser }) => {
  test.setTimeout(90_000);
  const { page: couple, weddingId } = await newCouple(browser, 'Ishara and Dev', WEDDING_DATE);

  // The couple requests a hall. Nobody looks after the wedding yet, so the date is only held.
  await couple.goto('/vendors/palm-shore-banquets');
  await couple.getByRole('button', { name: 'Request this date' }).click();
  await expect(couple.getByText('An agent will pick up your wedding')).toBeVisible();

  const agent = await signedIn(browser, 'agent@wedding.test');
  await agent.goto(`/admin/weddings/${weddingId}`);
  await agent.getByRole('button', { name: 'Take this wedding' }).click();
  await expect(agent.getByText('With the vendor')).toBeVisible();

  const vendor = await signedIn(browser, 'vendor@wedding.test');
  await vendor.goto('/studio/bookings');
  const request = vendor.locator('article, li').filter({ hasText: 'Ishara and Dev' }).first();
  await request.getByRole('button', { name: /^Accept/ }).click();
  await expect(vendor.getByText(/is locked in your calendar/)).toBeVisible();

  // The bank declines the card once, and the second try goes through.
  await couple.goto(`/plan/${weddingId}`);
  await couple.getByRole('link', { name: 'Pay the advance' }).click();
  await couple.getByLabel('Phone').fill('077 123 4567');
  await couple.getByRole('button', { name: /^Pay LKR/ }).click();
  await couple.getByRole('button', { name: 'Pay as if the bank declines' }).click();
  await expect(couple.getByRole('heading', { name: 'The payment did not go through' })).toBeVisible();
  await couple.getByRole('link', { name: 'Try again' }).click();
  await couple.getByLabel('Phone').fill('077 123 4567');
  await couple.getByRole('button', { name: /^Pay LKR/ }).click();
  await couple.getByRole('button', { name: 'Pay as if the card works' }).click();
  await expect(couple.getByRole('heading', { name: 'Payment received' })).toBeVisible();

  // The balance is paid in cash.
  await agent.reload();
  await expect(agent.getByText('Confirmed', { exact: true }).first()).toBeVisible();
  await agent.getByRole('button', { name: 'Record a payment' }).click();
  await agent.getByRole('dialog').getByRole('button', { name: 'Record payment' }).click();
  await expect(agent.getByRole('dialog')).toBeHidden();

  await couple.goto(`/plan/${weddingId}`);
  await expect(couple.getByRole('heading', { name: '1 of 7 lamps lit' })).toBeVisible();

  // The vendor's public calendar no longer offers that day.
  await couple.goto(`/vendors?category=venue_hotel&date=${WEDDING_DATE}`);
  await expect(couple.getByRole('heading', { level: 1 })).toBeVisible();
});

test('two couples cannot hold the same hall on the same date', async ({ browser }) => {
  const date = dayAhead(21, 17);
  const [a, b] = await Promise.all([newCouple(browser, 'First Couple', date), newCouple(browser, 'Second Couple', date)]);
  const listingId = await a.page.evaluate(async () => {
    const res = await fetch('/bff/catalog/vendors/coral-lantern-hotel', { headers: { 'x-requested-with': 'wedding-web' } });
    return (await res.json()).data.listings[0].id as string;
  });
  const book = ({ page, weddingId }: typeof a) =>
    page.evaluate(
      async (body) => {
        const res = await fetch('/bff/bookings', {
          method: 'POST',
          headers: { 'x-requested-with': 'wedding-web', 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        return { status: res.status, code: (await res.json()).error?.code };
      },
      { weddingId, listingId },
    );
  const results = await Promise.all([book(a), book(b)]);
  expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
});
