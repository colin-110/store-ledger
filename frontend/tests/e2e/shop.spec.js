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

// Nothing wider than the phone's screen. (Compared with the screen's own width: a phone that zooms out
// to show a too-wide page reports the wider width as window.innerWidth.)
const fits = (page) => page.evaluate((w) => document.documentElement.scrollWidth <= w, page.viewportSize().width);
const writes = async (request) => (await request.get(`${API}/__log`)).json();
const tab = (page, name) => page.getByRole('navigation').getByRole('button', { name, exact: true });
const strip = (page) => page.locator('.strip');
// Settings is the ⚙ in the header: a list of rows, one open at a time.
const settingsButton = (page) => page.getByRole('button', { name: 'Settings' });
async function openSection(page, name) {
  const section = page.locator('details.section').filter({ has: page.locator('summary', { hasText: name }) });
  await section.locator('summary').click();
  await expect(section).toHaveAttribute('open', '');
  return section;
}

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
  await expect(settingsButton(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
  await expect(page.locator('button.entry')).toHaveCount(0); // the owner cannot open entries
  await page.getByText('History', { exact: true }).click();
  await expect(page.getByRole('row').nth(1)).toContainText('₹640');
});

test('Settings: opening cash and old credit, seen under Money', async ({ page, request }) => {
  await request.post(`${API}/__reset`, { data: { entries: [{ date: TODAY, type: 'rate', product: 'chicken', amount: 160 }] } });
  await page.goto('/alex');
  await settingsButton(page).click();
  const cash = await openSection(page, 'Opening cash');
  await cash.getByRole('textbox').fill('2500');
  await cash.getByRole('button', { name: 'Save' }).click();

  const credit = await openSection(page, 'Old credit');
  await expect(cash).not.toHaveAttribute('open', ''); // one row open at a time
  await credit.getByLabel('Customer').fill('Customer C');
  await credit.getByLabel(/Amount owed/).fill('1200');
  await credit.getByRole('button', { name: 'Save' }).click();

  await tab(page, 'Money').click();
  await expect(page.getByRole('button', { name: /^Customer C/ })).toContainText('₹1,200');
  await tab(page, 'Sale').click();
  await expect(strip(page)).toContainText('Cash in hand: ₹2,500');
  expect((await writes(request)).map((w) => w.body.type)).toEqual(['opening', 'credit_old']);
});

test('Settings: the shop name is saved to the backend and used in the WhatsApp message', async ({ page, request }) => {
  await page.goto('/alex');
  await settingsButton(page).click();
  const shop = await openSection(page, 'Shop settings');
  await shop.getByLabel(/Shop name/).fill('Test Stall');
  await shop.getByRole('button', { name: 'Save' }).click();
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
  await page.locator('button.entry').first().click(); // tapping an entry opens it
  await page.getByRole('button', { name: 'Delete' }).click();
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

test('every tab and every Settings row fits the phone screen, in either language; the menu is one line', async ({ page }) => {
  const overflow = () => page.evaluate((w) => document.documentElement.scrollWidth - w, page.viewportSize().width);
  for (const lang of ['en', 'ml']) {
    await page.addInitScript((l) => localStorage.setItem('lang', l), lang);
    await page.goto('/alex');
    const buttons = page.getByRole('navigation').getByRole('button');
    const names = await buttons.allTextContents();
    expect(names.length).toBe(4);
    // All four on one line, and no word broken over two lines
    const boxes = await buttons.evaluateAll((list) => list.map((b) => ({ top: b.getBoundingClientRect().top, lines: Math.round(b.scrollHeight / parseFloat(getComputedStyle(b).lineHeight)) })));
    expect(new Set(boxes.map((b) => Math.round(b.top))).size, `${lang}: tabs on one line`).toBe(1);
    expect(boxes.every((b) => b.lines <= 2 && b.lines >= 1)).toBe(true);
    for (const name of names) {
      await tab(page, name).click();
      expect(await overflow(), `${lang} "${name}" is wider than the screen`).toBeLessThanOrEqual(0);
    }
    await page.locator('header .gear').click();
    const rows = page.locator('details.section > summary');
    expect(await rows.count()).toBe(7);
    for (let i = 0; i < 7; i++) {
      await rows.nth(i).click();
      expect(await overflow(), `${lang} Settings row ${i + 1} is wider than the screen`).toBeLessThanOrEqual(0);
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
  await settingsButton(page).click();
  const card = await openSection(page, 'Products');
  await card.getByRole('button', { name: 'Add a product' }).click();
  await card.getByLabel('Name in Malayalam').fill('മുട്ട');
  await card.getByLabel('Name in English').fill('Eggs');
  await card.getByRole('radio', { name: 'By count' }).click();
  await card.getByLabel(/called, in English/).fill('egg');
  await card.getByRole('button', { name: 'Add' }).click();
  await expect.poll(async () => (await (await request.get(`${API}/settings`)).json()).products?.eggs?.unit).toBe('packet');

  // Stock and rate, from Settings
  const stock = await openSection(page, 'Correct stock');
  await stock.getByRole('button', { name: 'Eggs' }).click();
  await stock.locator('label', { hasText: /^egg/ }).getByRole('textbox').fill('90');
  await stock.getByRole('button', { name: 'Save' }).click();
  const rates = await openSection(page, "Today's rates");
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
  await expect(strip(page)).toContainText('₹7/egg');
  await expect(strip(page)).toContainText('Left 78 egg');
  const log = await writes(request);
  expect(log.filter((w) => w.path === '/entries').map((w) => w.body.type)).toEqual(['count', 'rate', 'sale']);
});

test('a wrong entry is fixed from the Day tab: tapping it opens it filled in, Save changes it', async ({ page, request }) => {
  await request.post(`${API}/__reset`, { data: { entries: [...morning, { date: TODAY, type: 'sale', product: 'chicken', birds: 1, kg: 1.5, amount: 240, mode: 'cash' }] } });
  await page.goto('/alex');
  await tab(page, 'Day').click();
  await page.locator('button.entry', { hasText: 'Sale' }).click();
  const form = page.locator('.entries form');
  await expect(form.getByLabel(/Amount paid/)).toHaveValue('240');
  await form.getByLabel(/Amount paid/).fill('250');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toHaveCount(0);
  await expect(page.locator('.entries')).toContainText('₹250');
  await expect(page.getByRole('heading', { level: 2 })).toContainText('₹1,250');
  const log = await writes(request);
  expect(log.map((w) => w.method)).toEqual(['PATCH']);
  expect(log[0].body).toMatchObject({ amount: 250, kg: 1.5, birds: 1, mode: 'cash' });
});

test('credit: a customer opens to their lines; a number added there is saved, and Send on WhatsApp copies the photo and opens their chat', async ({ page, request }) => {
  // WhatsApp is not opened for real: the link is recorded.
  await page.addInitScript(() => { window.open = (url) => { window.__opened = url; return {}; }; });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await request.post(`${API}/__reset`, { data: { entries: [
    ...morning,
    { date: TODAY, type: 'sale', product: 'chicken', birds: 1, kg: 2, amount: 300, mode: 'credit', customer: 'Customer A' },
  ] } });
  await page.goto('/alex');
  await tab(page, 'Money').click();
  await page.getByRole('button', { name: /^Customer A/ }).click();
  const person = page.locator('.person');
  await expect(person.locator('.owed')).toContainText('₹300');
  await expect(person.locator('.entries li')).toHaveCount(1);
  await person.getByRole('button', { name: 'Add number' }).click();
  await person.getByRole('textbox').fill('98765 43210');
  await person.getByRole('button', { name: 'Save', exact: true }).click();
  await person.getByRole('button', { name: 'Send on WhatsApp' }).click();
  await expect(person.getByText(/^Photo copied\./)).toBeVisible();
  expect(await page.evaluate(() => window.__opened)).toMatch(/^https:\/\/wa\.me\/919876543210\?text=.*%E2%82%B9300/);
  // The copied photo is a real PNG.
  const types = await page.evaluate(async () => (await navigator.clipboard.read()).flatMap((i) => i.types));
  expect(types).toContain('image/png');
  expect((await writes(request)).filter((w) => w.path === '/customers')).toEqual([
    { method: 'POST', path: '/customers', body: { name: 'Customer A', phone: '+919876543210' } },
  ]);
  // Nothing on the page is wider than the phone.
  expect(await fits(page)).toBe(true);
});

test("owner: the Month tab adds up the days, and the accountant's Excel file downloads", async ({ page, request }) => {
  await request.post(`${API}/__reset`, { data: { entries: [
    ...morning,
    { date: TODAY, type: 'sale', product: 'chicken', birds: 1, kg: 2, amount: 320, mode: 'cash' },
    { date: TODAY, type: 'payout', amount: 100, label: 'tea' },
  ] } });
  await page.goto('/');
  await tab(page, 'Month').click();
  await expect(page.getByRole('heading', { name: 'January 2026' })).toBeVisible();
  await expect(page.locator('table.days tbody tr')).toHaveText(['1₹320₹100₹1,220']);
  // The month fits the phone: nothing wider than the screen (a wider page made the phone zoom out).
  expect(await fits(page)).toBe(true);
  await page.getByText("For the accountant (Excel)").click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download Excel' }).click()]);
  expect(download.suggestedFilename()).toBe('accounts_2026-01-01.xlsx');
  const bytes = await (await download.createReadStream()).toArray();
  const file = Buffer.concat(bytes);
  expect(file.subarray(0, 2).toString()).toBe('PK'); // an .xlsx is a zip
  expect(file.length).toBeGreaterThan(5000);
  await expect(page.getByText('Saved accounts_2026-01-01.xlsx to Downloads')).toBeVisible();
  expect(await fits(page)).toBe(true);
});

test("every owner tab fits the phone screen in either language, even with lakh amounts", async ({ page, request }) => {
  await request.post(`${API}/__reset`, { data: { entries: [
    { date: TODAY, type: 'opening', amount: 150000 },
    { date: TODAY, type: 'opening', product: 'chicken', birds: 10, kg: 20 },
    { date: TODAY, type: 'sale', product: 'chicken', birds: 5, kg: 9.5, amount: 125000, mode: 'credit', customer: 'Customer with a long name' },
    { date: TODAY, type: 'payout', amount: 110000, label: 'supplier' },
  ] } });
  for (const lang of ['en', 'ml']) {
    await page.addInitScript((l) => localStorage.setItem('lang', l), lang);
    await page.goto('/');
    const names = await page.getByRole('navigation').getByRole('button').allTextContents();
    expect(names.length).toBe(3);
    for (const name of names) {
      await tab(page, name).click();
      expect(await fits(page), `${lang} "${name}" is wider than the screen`).toBe(true);
    }
  }
});
