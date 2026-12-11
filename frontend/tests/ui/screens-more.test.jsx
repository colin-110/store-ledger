// @vitest-environment jsdom
// The rest of the screens: every form on the Stock and Money tabs, credit sales, rates, History, Credit,
// Import, the date picker, the address, Malayalam, and what happens when saving or loading fails.
import { test, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, render, screen, within } from '@testing-library/react';
import App from '../../src/ui/App.jsx';
import { LANGS } from '../../src/ui/i18n.js';
import { TODAY, fakeStore, morning, user, labelled, pick, strip } from './helpers.js';

const lastSaved = (store) => store.addEntry.mock.calls.at(-1)[0];
const box = (label) => within(labelled(label)).getByRole('textbox');

// ---- Stock tab ----
test('stock received: chicken birds and kg are added to the stock', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await u.click(screen.getByRole('button', { name: 'Stock' }));
  await u.type(box('Birds'), '36');
  await u.type(box('Weight (kg)'), '82');
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(lastSaved(store)).toMatchObject({ type: 'delivery', product: 'chicken', birds: 36, kg: 82, source: 'app' });
  expect(strip().getByText('Left 46 Birds, 102 kg')).toBeTruthy();
});

test('stock received: masala asks for packets only', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await u.click(screen.getByRole('button', { name: 'Stock' }));
  await u.click(screen.getByRole('button', { name: 'Masala' }));
  expect(screen.queryByText('Birds', { selector: 'label' })).toBeNull();
  expect(screen.queryByText('Weight (kg)', { selector: 'label' })).toBeNull();
  await u.type(box('Packets'), '54');
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(lastSaved(store)).toMatchObject({ type: 'delivery', product: 'masala', packets: 54, kg: null });
});

test('stock received with no weight is refused', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await u.click(screen.getByRole('button', { name: 'Stock' }));
  await u.type(box('Birds'), '10');
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByText('Please fix:')).toBeTruthy();
  expect(store.addEntry).not.toHaveBeenCalled();
});

test('died: always chicken, birds and kg come off the stock', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await u.click(screen.getByRole('button', { name: 'Stock' }));
  await u.click(screen.getByRole('button', { name: 'Died' }));
  expect(screen.queryByRole('button', { name: 'Meat' })).toBeNull(); // no product choice
  await u.type(box('Birds'), '1');
  await u.type(box('Weight (kg)'), '2.1');
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(lastSaved(store)).toMatchObject({ type: 'death', product: 'chicken', birds: 1, kg: 2.1 });
  expect(strip().getByText('Left 9 Birds, 17.9 kg')).toBeTruthy();
});

// ---- Money tab ----
test('other income goes into the cash', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await u.click(screen.getByRole('button', { name: 'Money' }));
  await u.click(screen.getByRole('button', { name: 'Other income' }));
  await u.type(screen.getByLabelText('What for'), 'liver');
  await u.type(screen.getByLabelText('Amount (₹)'), '50');
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(lastSaved(store)).toMatchObject({ type: 'other_income', label: 'liver', amount: 50 });
  expect(strip().getByText('Cash in hand: ₹1,050')).toBeTruthy();
});

test('credit paid back: needs who paid; cash goes in the drawer, GPay does not', async () => {
  const u = user();
  const store = fakeStore([...morning, { type: 'sale', product: 'chicken', birds: 1, kg: 2, amount: 320, mode: 'credit', customer: 'Customer A' }]);
  render(<App store={store} worker />);
  await u.click(screen.getByRole('button', { name: 'Money' }));
  await u.click(screen.getByRole('button', { name: 'Credit paid back' }));
  await u.type(screen.getByLabelText(/Amount paid/), '200');
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByText('who paid back is missing')).toBeTruthy();

  await u.type(screen.getByLabelText('Customer'), 'Customer A');
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(lastSaved(store)).toMatchObject({ type: 'credit_paid', customer: 'Customer A', amount: 200, mode: 'cash' });
  expect(strip().getByText('Cash in hand: ₹1,200')).toBeTruthy();

  await u.type(screen.getByLabelText('Customer'), 'Customer A');
  await u.click(screen.getByRole('button', { name: 'GPay' }));
  await u.type(screen.getByLabelText(/Amount paid/), '120');
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(lastSaved(store)).toMatchObject({ mode: 'gpay', amount: 120 });
  expect(strip().getByText('Cash in hand: ₹1,200')).toBeTruthy();
});

// ---- Sale tab ----
test('credit sale: the customer box appears and is required; the Credit tab then shows who owes', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  expect(screen.queryByLabelText('Customer')).toBeNull();
  await u.click(within(document.querySelector('form')).getByRole('button', { name: 'Credit' }));
  await u.click(pick('Birds', 1));
  await u.click(pick('Kg', 2));
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByText('a credit sale needs a customer')).toBeTruthy();

  await u.type(screen.getByLabelText('Customer'), 'Customer B');
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(lastSaved(store)).toMatchObject({ type: 'sale', mode: 'credit', customer: 'Customer B', amount: 320 });
  expect(strip().getByText('Cash in hand: ₹1,000')).toBeTruthy(); // credit is not cash

  await u.click(screen.getByRole('button', { name: 'Money' })); // who owes is under Money
  expect(screen.getByText('Customer B')).toBeTruthy();
  expect(screen.getByText('₹320')).toBeTruthy();
});

test('GPay sale is a sale but not cash in hand', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await u.click(screen.getByRole('button', { name: 'GPay' }));
  await u.click(pick('Birds', 1));
  await u.click(pick('Kg', 1));
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(lastSaved(store)).toMatchObject({ mode: 'gpay', amount: 160 });
  expect(strip().getByText('Cash in hand: ₹1,000')).toBeTruthy();
});

test('a typed amount is kept instead of the suggestion', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await u.click(pick('Birds', 1));
  await u.click(pick('Kg', 2));
  const amount = screen.getByLabelText(/Amount paid/);
  await u.clear(amount);
  await u.type(amount, '300');
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(lastSaved(store)).toMatchObject({ kg: 2, amount: 300 });
});

test('meat sale has no birds box and uses the meat rate', async () => {
  const u = user();
  const store = fakeStore([...morning, { type: 'rate', product: 'meat', amount: 460 }]);
  render(<App store={store} worker />);
  await u.click(within(document.querySelector('form')).getByRole('button', { name: 'Meat' }));
  expect(screen.queryByText('Birds', { selector: 'label' })).toBeNull();
  await u.click(pick('Kg', 1));
  expect(screen.getByLabelText(/Amount paid/).value).toBe('460');
});

test('masala sale is by the packet', async () => {
  const u = user();
  const store = fakeStore([...morning, { type: 'rate', product: 'masala', amount: 10 }]);
  render(<App store={store} worker />);
  await u.click(within(document.querySelector('form')).getByRole('button', { name: 'Masala' }));
  await u.click(pick('Packets', 3));
  expect(screen.getByLabelText(/Amount paid/).value).toBe('30');
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(lastSaved(store)).toMatchObject({ product: 'masala', packets: 3, amount: 30, kg: null });
});

test('the ▲ ▼ arrows step the number, never below 0', async () => {
  const u = user();
  render(<App store={fakeStore(morning)} worker />);
  const grams = labelled('Grams');
  const up = within(grams).getByRole('button', { name: 'up' });
  const down = within(grams).getByRole('button', { name: 'down' });
  await u.click(up);
  await u.click(up);
  expect(within(grams).getByRole('textbox').value).toBe('100'); // grams go up in 50s
  await u.click(down);
  await u.click(down);
  await u.click(down);
  expect(within(grams).getByRole('textbox').value).toBe('0');
});

// ---- Rates on the Sale tab ----
test('changing a rate later in the day updates today\'s rate; a new product\'s rate is added', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  // Folded away below the sale form until tapped
  const fold = screen.getByText("Today's rates").closest('details');
  expect(fold.open).toBe(false);
  expect(document.querySelector('form').compareDocumentPosition(fold) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  await u.click(screen.getByText("Today's rates"));
  expect(fold.open).toBe(true);
  const rates = within(fold);
  const [chicken, meat] = rates.getAllByRole('textbox');
  const [setChicken, setMeat] = rates.getAllByRole('button', { name: 'Set' });
  expect(setChicken.disabled).toBe(true); // nothing changed yet

  await u.clear(chicken);
  await u.type(chicken, '170');
  await u.click(setChicken);
  expect(store.updateEntry).toHaveBeenCalledWith('e3', { amount: 170 });
  expect(strip().getByText('₹170/kg')).toBeTruthy();

  await u.type(meat, '460');
  await u.click(setMeat);
  expect(lastSaved(store)).toMatchObject({ type: 'rate', product: 'meat', amount: 460, date: TODAY });
});

test('a rate being typed is kept when another entry arrives; a box not touched follows the new saved rate', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await u.click(screen.getByText("Today's rates"));
  const rates = within(screen.getByText("Today's rates").closest('details'));
  const [chicken, meat] = rates.getAllByRole('textbox');
  await u.type(meat, '46');

  // Another entry syncs in while Alex is typing (here: today's chicken rate changed elsewhere)
  await act(() => store.updateEntry('e3', { amount: 175 }));
  expect(meat.value).toBe('46');
  expect(chicken.value).toBe('175');

  await u.type(meat, '0');
  await u.click(rates.getAllByRole('button', { name: 'Set' })[1]);
  expect(lastSaved(store)).toMatchObject({ type: 'rate', product: 'meat', amount: 460 });
});

// ---- Day picker, History, Credit ----
test('the date picker shows an earlier day; History opens a day', async () => {
  const u = user();
  const store = fakeStore([
    { date: '2025-12-31', type: 'opening', amount: 500 },
    { date: '2025-12-31', type: 'payout', amount: 100, label: 'tea' },
    ...morning,
  ]);
  render(<App store={store} worker />);
  await u.click(screen.getByRole('button', { name: 'Day' }));
  await u.click(screen.getByText('History')); // the fold under the day
  const rows = screen.getAllByRole('row').slice(1);
  expect(rows.map((r) => r.cells[0].textContent)).toEqual(['01-01', '12-31']); // newest first
  expect(within(rows[1]).getByText('₹400')).toBeTruthy();

  await u.click(rows[1]);
  expect(screen.getByRole('heading', { level: 2 }).textContent).toContain('₹400');
  expect(within(labelled('Date')).getByDisplayValue('2025-12-31')).toBeTruthy();
  expect(screen.getByText(/tea/)).toBeTruthy();
});

test('Credit tab: nobody owes, and money paid back for credit from before is listed apart', async () => {
  const u = user();
  render(<App store={fakeStore([...morning, { type: 'credit_paid', amount: 380, mode: 'cash', customer: 'Customer A' }])} worker={false} />);
  await u.click(screen.getByRole('button', { name: 'Credit' }));
  expect(screen.getByText('Nobody owes the shop money.')).toBeTruthy();
  expect(screen.getByText('Paid back for credit from before these records')).toBeTruthy();
  expect(screen.getByText('₹380')).toBeTruthy();
});

test('a day with nothing entered says so', async () => {
  const u = user();
  render(<App store={fakeStore([{ date: '2025-12-31', type: 'opening', amount: 500 }])} worker={false} />);
  expect(screen.getByText('Nothing entered for this day yet.')).toBeTruthy();
  await u.click(screen.getByText('History')); // the fold under the day
  expect(screen.getAllByRole('row')).toHaveLength(2);
});

test('flags on a day show a ⚠ in History and a list on the Day screen', async () => {
  const u = user();
  render(<App store={fakeStore([{ type: 'payout', amount: 50, label: 'tea' }, { type: 'rate', product: 'chicken', amount: 160 }])} worker />);
  await u.click(screen.getByRole('button', { name: 'Day' }));
  expect(screen.getByText('To check')).toBeTruthy();
  expect(screen.getByText(/no opening cash/)).toBeTruthy();
  await u.click(screen.getByText('History')); // the fold under the day
  expect(screen.getByText('⚠')).toBeTruthy();
});

// ---- Import ----
test('import: data.csv is checked, previewed and uploaded as CSV rows', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await u.click(screen.getByRole('button', { name: 'Settings' }));
  await u.click(screen.getByText('Import'));
  const text = readFileSync(join(process.cwd(), '..', 'data.csv'), 'utf8');
  const rows = text.trim().split('\n').length - 1;
  await u.upload(document.querySelector('input[type=file]'), new File([text], 'data.csv', { type: 'text/csv' }));
  expect(await screen.findByText(`${rows} rows, 0 rejected`)).toBeTruthy();

  await u.click(screen.getByRole('button', { name: 'Upload' }));
  expect(store.importEntries).toHaveBeenCalledTimes(1);
  const sent = store.importEntries.mock.calls[0][0];
  expect(sent).toHaveLength(rows);
  expect(sent.every((e) => e.source === 'csv' && e.line > 1 && !('id' in e))).toBe(true);
  expect(await screen.findByText(`Imported: ${rows}`)).toBeTruthy();
});

test('import: bad rows are listed with their line, and a second upload is warned about', async () => {
  const u = user();
  const store = fakeStore([...morning, { type: 'payout', amount: 1, source: 'csv', line: 2 }]);
  render(<App store={store} worker />);
  await u.click(screen.getByRole('button', { name: 'Settings' }));
  await u.click(screen.getByText('Import'));
  const csv = 'date,type,amount\n2026-01-01,payout,5\nyesterday,payout,5\n';
  await u.upload(document.querySelector('input[type=file]'), new File([csv], 'x.csv', { type: 'text/csv' }));
  expect(await screen.findByText('2 rows, 1 rejected')).toBeTruthy();
  expect(screen.getByText(/line 3: date "yesterday" not understood/)).toBeTruthy();
  expect(screen.getByText(/already uploaded/)).toBeTruthy();
  await u.click(screen.getByRole('button', { name: 'Upload' }));
  expect(store.importEntries.mock.calls[0][0]).toHaveLength(1); // only the good row
});

test('export: every entry is downloaded as a CSV file named with today\'s date', async () => {
  const u = user();
  const clicked = [];
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { clicked.push(this.download); });
  render(<App store={fakeStore(morning)} worker />);
  await u.click(screen.getByRole('button', { name: 'Settings' }));
  await u.click(screen.getByText('Import'));
  await u.click(screen.getByRole('button', { name: 'Download all entries as CSV' }));
  expect(clicked).toEqual([`ledger-${TODAY}.csv`]);
  const blob = URL.createObjectURL.mock.calls[0][0];
  expect((await blob.text()).split('\n').filter(Boolean)).toHaveLength(morning.length + 1);
  click.mockRestore();
});

// ---- Address, language, failures ----
test('the address decides the screens: /alex is Alex, anything else is the owner', () => {
  window.history.pushState({}, '', '/alex');
  const { unmount } = render(<App store={fakeStore(morning)} />);
  expect(screen.getByRole('button', { name: 'Sale' })).toBeTruthy();
  unmount();
  window.history.pushState({}, '', '/');
  render(<App store={fakeStore(morning)} />);
  expect(screen.queryByRole('button', { name: 'Sale' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Day' })).toBeTruthy();
});

test('Malayalam is the default and every English label has a Malayalam one', () => {
  localStorage.clear();
  render(<App store={fakeStore(morning)} worker />);
  expect(screen.getByRole('button', { name: LANGS.ml.tab_sale })).toBeTruthy();
  expect(Object.keys(LANGS.ml).sort()).toEqual(Object.keys(LANGS.en).sort());
  for (const [k, v] of Object.entries(LANGS.ml)) expect(String(v).trim(), k).not.toBe('');
});

test('a failed save is shown, not lost silently', async () => {
  const u = user();
  const store = fakeStore(morning);
  store.addEntry.mockRejectedValueOnce(new Error('no signal and no space'));
  render(<App store={store} worker />);
  await u.click(pick('Birds', 1));
  await u.click(pick('Kg', 1));
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('no signal and no space')).toBeTruthy();
});

test('loading, then a database error, are shown on the page', () => {
  let fail;
  const store = { ...fakeStore([]), subscribe: (_ok, onError) => { fail = onError; return () => {}; } };
  render(<App store={store} worker />);
  expect(screen.getByText('Loading…')).toBeTruthy();
  fail('permission denied');
  return screen.findByText('permission denied');
});

test('settings that cannot be read fall back to the defaults; the shop still works', () => {
  const store = { ...fakeStore(morning), subscribeSettings: (_ok, onError) => { onError('permission-denied'); return () => {}; } };
  render(<App store={store} worker />);
  expect(screen.queryByText('permission-denied')).toBeNull();
  expect(screen.getByRole('button', { name: 'Sale' })).toBeTruthy();
});

test('tapping the word "Birds" or "Kg" goes to the box and does not pick 1', async () => {
  const u = user();
  render(<App store={fakeStore(morning)} worker />);
  await u.click(labelled('Birds'));
  expect(document.activeElement.id).toBe('sale-birds');
  expect(document.activeElement.value).toBe('');
  expect(pick('Birds', 1).className).toBe('chip');
  await u.click(labelled('Kg'));
  expect(document.activeElement.id).toBe('sale-kgWhole');
  expect(pick('Kg', 1).className).toBe('chip');
});
