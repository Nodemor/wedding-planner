import { expect, test } from '@playwright/test';
import { dayAhead, newCouple, signedIn } from './helpers';

test('a couple asks for someone who is not on the site and the agent arranges them', async ({ browser }) => {
  const { page: couple, weddingId } = await newCouple(browser, 'Tharu and Nim', dayAhead(8, 6));
  await couple.getByRole('button', { name: 'Ask for someone' }).click();
  const ask = couple.getByRole('dialog');
  await ask.getByLabel('Who or what').fill('Sound system from Weligama');
  await ask.getByLabel('Kind of vendor').selectOption('dance_music');
  await ask.getByRole('button', { name: 'Send to my agent' }).click();
  await expect(couple.getByText('Your agent is looking')).toBeVisible();

  const agent = await signedIn(browser, 'agent2@wedding.test');
  await agent.goto(`/admin/weddings/${weddingId}`);
  await agent.getByRole('button', { name: 'Take this wedding' }).click();
  await agent.getByRole('link', { name: /Custom requests/ }).click();
  await agent.getByRole('button', { name: 'Mark as arranged' }).click();
  const arrange = agent.getByRole('dialog');
  await arrange.getByLabel('Who you arranged').fill('Weligama Sounds');
  await arrange.getByLabel('Agreed price in rupees').fill('28,000');
  await arrange.getByRole('button', { name: 'Mark as arranged' }).click();
  await expect(arrange).toBeHidden();

  await couple.reload();
  await expect(couple.getByText('Weligama Sounds')).toBeVisible();
  await expect(couple.getByRole('heading', { name: '1 of 7 lamps lit' })).toBeVisible();
});

test('an admin verifies a vendor and the public can see it', async ({ browser, page }) => {
  await page.goto('/vendors?q=Mirissa');
  await expect(page.getByText('No vendors match')).toBeVisible();

  const admin = await signedIn(browser, 'admin@wedding.test');
  await expect(admin.getByRole('heading', { name: 'What needs you' })).toBeVisible();
  await admin.goto('/admin/vendors?status=pending');
  await admin.getByRole('link', { name: /Mirissa/ }).click();
  await admin.getByRole('button', { name: 'Verify and publish' }).click();
  await expect(admin.getByText(/is live/)).toBeVisible();

  await page.reload();
  await expect(page.getByRole('link', { name: /Mirissa/ }).first()).toBeVisible();
});

test('a saved key is never shown again, and can be removed', async ({ browser }) => {
  const admin = await signedIn(browser, 'admin@wedding.test');
  await admin.goto('/admin/connections');
  const email = admin.getByRole('region', { name: 'Email (SMTP)' });
  await expect(email.getByText('Not set up')).toBeVisible();
  await email.getByLabel('Server').fill('127.0.0.1');
  await email.getByLabel(/^Password/).fill('never-shown-again');
  await email.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(email.getByText(/^Saved/)).toBeVisible();
  expect(await admin.content()).not.toContain('never-shown-again');
  await email.getByRole('button', { name: 'Remove the key' }).click();
  await expect(email.getByText(/^Saved/)).toBeHidden();
  await admin.goto('/admin/activity');
  await expect(admin.getByRole('heading', { level: 1 })).toBeVisible();
});

test('couples, vendors and agents cannot open admin pages', async ({ browser }) => {
  for (const [email, path] of [
    ['couple2@wedding.test', '/admin'],
    ['vendor@wedding.test', '/admin/payments'],
    ['agent@wedding.test', '/admin/people'],
    ['agent@wedding.test', '/admin/connections'],
  ] as const) {
    const page = await signedIn(browser, email);
    await page.goto(path);
    await expect(page.getByRole('heading', { name: /^(Overview|Payments|People|Connections)$/ })).toBeHidden();
    await page.context().close();
  }
});
