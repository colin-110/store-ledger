// End to end: the production build in a phone-sized Chrome, against the fake backend.
// The clock is fixed to 1 Jan 2026, 10 am, so "today" is always the same.
import { test, expect } from '@playwright/test';

const API = 'http://localhost:4010';
const TODAY = '2026-01-01';
const morning = [
  { date: TODAY, type: 'opening', amount: 1000 },
  { date: TODAY, type: 'opening', product: 'chicken', birds: 10, kg: 20 },
  { date: TODAY, type: 'rate', product: 'chicken', amount: 160 },
];

let consoleErrors;
let failedRequests;
test.beforeEach(async ({ page, request }) => {
  await request.post(`${API}/__reset`, { data: { entries: morning } });
  await page.clock.setFixedTime(new Date('2026-01-01T10:00:00'));
  await page.addInitScript(() => localStorage.setItem('lang', localStorage.getItem('lang') ?? 'en'));
  consoleErrors = [];
  failedRequests = [];
  // A failed request is checked by its address below; the browser's own "Failed to load resource" line says nothing more.
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && consoleErrors.push(m.text()));
  page.on('pageerror', (e) => consoleErrors.push(e.message));
  // The browser asks for /favicon.ico by itself; the site has none, which is harmless.
  page.on('response', (r) => r.status() >= 400 && !r.url().endsWith('/favicon.ico') && failedRequests.push(`${r.status()} ${r.url()}`));
});
test.afterEach(() => {
  expect(consoleErrors, 'no errors in the browser console').toEqual([]);
  expect(failedRequests, 'no failed requests').toEqual([]);
});

const writes = async (request) => (await request.get(`${API}/__log`)).json();
const tab = (page, name) => page.getByRole('navigation').getByRole('button', { name, exact: true });
const strip = (page) => page.locator('.strip');

test('morning: rates first, then a sale in kg and grams is saved to the backend', async ({ page, request }) => {
  await request.post(`${API}/__reset`, { data: { entries: morning.slice(0, 2) } });
  await page.goto('/alex');
  await expect(page.getByText("Today's rates")).toBeVisible();
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await page.getByRole('button', { name: 'Save rates' }).click();

  await expect(tab(page, 'Sale')).toBeVisible();
  const form = page.locator('form');
  await form.locator('label', { hasText: 'Birds' }).getByText('1', { exact: true }).click();
  await form.locator('label', { hasText: /^Kg/ }).getByText('2', { exact: true }).click();
  await form.locator('label', { hasText: 'Grams' }).getByRole('textbox').fill('850');
  await expect(page.getByText('= 2.85 kg')).toBeVisible();
  await expect(page.getByLabel(/Amount paid/)).toHaveValue('450');
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(strip(page)).toContainText('Left 9 Birds, 17.15 kg');
  const log = await writes(request);
  expect(log.map((w) => w.body.type)).toEqual(['rate', 'sale']);
  expect(log[1]).toMatchObject({ method: 'POST', path: '/entries', body: { type: 'sale', birds: 1, kg: 2.85, amount: 450, source: 'app' } });
});

test('the rates fold is closed below the sale form, and opens when tapped', async ({ page }) => {
  await page.goto('/alex');
  const fold = page.locator('details', { hasText: "Today's rates" });
  await expect(fold).not.toHaveAttribute('open');
  await expect(fold.getByRole('textbox').first()).toBeHidden();
  const formBox = await page.locator('form').boundingBox();
  const foldBox = await fold.boundingBox();
  expect(foldBox.y).toBeGreaterThan(formBox.y + formBox.height - 1);
  await fold.getByText("Today's rates").click();
  await expect(fold.getByRole('textbox').first()).toBeVisible();
});

test('payout needs a reason; then the cash goes down', async ({ page }) => {
  await page.goto('/alex');
  await tab(page, 'Money').click();
  await page.getByLabel('Amount (₹)').fill('700');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Write what it was for')).toBeVisible();
  await page.getByLabel('What for').fill('Gokulam');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(strip(page)).toContainText('Cash in hand: ₹300');
});

test('owner: read-only screens show what Alex entered', async ({ page, request }) => {
  await request.post(`${API}/__reset`, { data: { entries: [...morning, { date: TODAY, type: 'sale', product: 'chicken', birds: 2, kg: 4, amount: 640 }] } });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 2 })).toContainText('₹1,640');
  await expect(tab(page, 'Sale')).toHaveCount(0);
  await expect(tab(page, 'Settings')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
  await tab(page, 'History').click();
  await expect(page.getByRole('row').nth(1)).toContainText('₹640');
});

test('Settings: opening cash and old credit, seen on the Credit tab', async ({ page, request }) => {
  await request.post(`${API}/__reset`, { data: { entries: [{ date: TODAY, type: 'rate', product: 'chicken', amount: 160 }] } });
  await page.goto('/alex');
  await tab(page, 'Settings').click();
  const cash = page.locator('.card', { has: page.getByText('Opening cash', { exact: true }) });
  await cash.getByRole('textbox').fill('2500');
  await cash.getByRole('button', { name: 'Save' }).click();

  const credit = page.locator('.card', { has: page.locator('strong', { hasText: 'Old credit' }) });
  await credit.getByLabel('Customer').fill('Customer C');
  await credit.getByLabel(/Amount owed/).fill('1200');
  await credit.getByRole('button', { name: 'Save' }).click();

  await tab(page, 'Credit').click();
  await expect(page.getByRole('row', { name: /Customer C/ })).toContainText('₹1,200');
  await tab(page, 'Sale').click();
  await expect(strip(page)).toContainText('Cash in hand: ₹2,500');
  expect((await writes(request)).map((w) => w.body.type)).toEqual(['opening', 'credit_old']);
});

test('Settings: the shop name is saved to the backend and used in the WhatsApp message', async ({ page, request }) => {
  await page.goto('/alex');
  await tab(page, 'Settings').click();
  await page.getByLabel(/Shop name/).fill('Test Stall');
  await page.locator('.card', { hasText: 'Shop settings' }).getByRole('button', { name: 'Save' }).click();
  await expect.poll(async () => (await request.get(`${API}/settings`)).json()).toMatchObject({ shopName: 'Test Stall' });

  await page.evaluate(() => { window.open = (url) => { window.__opened = url; }; });
  await tab(page, 'Day').click();
  await page.getByRole('button', { name: 'Send to owner on WhatsApp' }).click();
  const url = await page.evaluate(() => window.__opened);
  expect(url).toMatch(/^https:\/\/wa\.me\/\?text=/);
  expect(decodeURIComponent(url.split('text=')[1]).split('\n')[0]).toBe('*Test Stall*');
});

test('delete needs two taps', async ({ page, request }) => {
  await page.goto('/alex');
  await tab(page, 'Day').click();
  await page.getByRole('button', { name: 'Delete' }).first().click();
  expect(await writes(request)).toEqual([]);
  await page.getByRole('button', { name: 'Tap again to delete' }).click();
  await expect.poll(async () => (await writes(request)).map((w) => w.method)).toEqual(['DELETE']);
});

test('Malayalam: the switch changes the labels and is remembered after a reload', async ({ page }) => {
  await page.goto('/alex');
  await page.getByRole('button', { name: 'മലയാളം' }).click();
  await expect(tab(page, 'വിൽപ്പന')).toBeVisible();
  await page.reload();
  await expect(tab(page, 'വിൽപ്പന')).toBeVisible();
});

test('every tab fits the phone screen: nothing sticks out sideways, in either language', async ({ page }) => {
  for (const lang of ['en', 'ml']) {
    await page.addInitScript((l) => localStorage.setItem('lang', l), lang);
    await page.goto('/alex');
    const names = await page.getByRole('navigation').getByRole('button').allTextContents();
    expect(names.length).toBe(8);
    for (const name of names) {
      await tab(page, name).click();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${lang} "${name}" is ${overflow}px wider than the screen`).toBeLessThanOrEqual(0);
    }
  }
});

test('a direct link to /alex works (no 404 from the server)', async ({ page }) => {
  const res = await page.goto('/alex');
  expect(res.status()).toBe(200);
  await expect(tab(page, 'Sale')).toBeVisible();
});

test('the backend being down is shown on the page', async ({ page }) => {
  await page.route(`${API}/entries`, (route) => route.fulfill({ status: 503, body: 'down for maintenance' }));
  await page.goto('/alex');
  await expect(page.getByText(/503 down for maintenance/)).toBeVisible();
  failedRequests = []; // this test fails the request on purpose
});

test('Settings: add eggs, give them a rate, sell some, and see the stock go down', async ({ page, request }) => {
  await page.goto('/alex');
  await tab(page, 'Settings').click();
  const card = page.locator('.card', { has: page.locator('strong', { hasText: /^Products$/ }) });
  await card.getByRole('button', { name: 'Add a product' }).click();
  await card.getByLabel('Name in Malayalam').fill('മുട്ട');
  await card.getByLabel('Name in English').fill('Eggs');
  await card.getByRole('radio', { name: 'By count' }).click();
  await card.getByLabel(/called, in English/).fill('egg');
  await card.getByRole('button', { name: 'Add' }).click();
  await expect.poll(async () => (await (await request.get(`${API}/settings`)).json()).products?.eggs?.unit).toBe('packet');

  // Stock and rate, from Settings
  const stock = page.locator('form', { has: page.locator('strong', { hasText: 'Correct stock' }) });
  await stock.getByRole('button', { name: 'Eggs' }).click();
  await stock.locator('label', { hasText: /^egg/ }).getByRole('textbox').fill('90');
  await stock.getByRole('button', { name: 'Save' }).click();
  const rates = page.locator('.card', { has: page.locator('strong', { hasText: "Today's rates" }) });
  const eggRow = rates.locator('.row', { hasText: 'Eggs' });
  await eggRow.getByRole('textbox').fill('7');
  await eggRow.getByRole('button').click();

  // Sell a dozen
  await tab(page, 'Sale').click();
  await page.locator('form').getByRole('button', { name: 'Eggs' }).click();
  await page.locator('form label', { hasText: /^egg/ }).getByRole('textbox').fill('12');
  await expect(page.getByLabel(/Amount paid/)).toHaveValue('84');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(strip(page)).toContainText('Eggs');
  await expect(strip(page)).toContainText('₹7 ₹/egg');
  await expect(strip(page)).toContainText('Left 78 egg');
  const log = await writes(request);
  expect(log.filter((w) => w.path === '/entries').map((w) => w.body.type)).toEqual(['count', 'rate', 'sale']);
});
