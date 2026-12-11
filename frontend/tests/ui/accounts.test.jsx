// @vitest-environment jsdom
// The Excel download for the accountant, the owner's Month tab, and the UPI ID setting.
import { test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import App from '../../src/ui/App.jsx';
import { fakeStore, morning, user, labelled } from './helpers.js';

const written = vi.hoisted(() => ({ sheets: null, fail: null }));
vi.mock('write-excel-file/universal-single-thread', () => ({
  default: (sheets) => ({
    toBlob: async () => {
      if (written.fail) throw new Error(written.fail);
      written.sheets = sheets;
      return new Blob(['xlsx']);
    },
  }),
}));

let click;
beforeEach(() => {
  written.sheets = null;
  written.fail = null;
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
  click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const sale = { type: 'sale', product: 'chicken', birds: 1, kg: 2, amount: 320, mode: 'cash' };
const excel = () => within(document.querySelector('details.excel'));
const dateBox = (label) => within(document.querySelector('details.excel')).getByText(label, { selector: 'label' }).querySelector('input');

test('Day tab: the Excel file for the accountant covers the day on screen, or any range', async () => {
  const u = user();
  render(<App store={fakeStore([...morning, sale])} worker />);
  await u.click(screen.getByRole('button', { name: 'Day' }));
  await u.click(screen.getByText('For the accountant (Excel)'));
  expect(dateBox('From').value).toBe('2026-01-01');
  expect(dateBox('To').value).toBe('2026-01-01');
  await u.click(excel().getByRole('button', { name: 'Download Excel' }));
  expect(written.sheets.map((s) => s.sheet)).toEqual(['Summary', 'Day book', 'Sales', 'Expenses', 'Other income', 'Debtors', 'Credit lines', 'Stock']);
  expect(written.sheets[0].data[0][0].value).toBe("St. Joseph's Chicken Stall: Daily summary");
  expect(click.mock.contexts[0].download).toBe('accounts_2026-01-01.xlsx');
  expect(excel().getByText('Saved accounts_2026-01-01.xlsx to Downloads')).toBeTruthy();

  // A range the wrong way round is refused.
  await u.clear(dateBox('From'));
  await u.type(dateBox('From'), '2026-01-02');
  await u.click(excel().getByRole('button', { name: 'Download Excel' }));
  expect(excel().getByText('"From" must be on or before "To"')).toBeTruthy();
  await u.clear(dateBox('From'));
  await u.type(dateBox('From'), '2025-12-01');
  written.fail = 'disk full';
  await u.click(excel().getByRole('button', { name: 'Download Excel' }));
  expect(excel().getByText('disk full')).toBeTruthy();
});

test('Excel: the sheets are in English even when the app is in Malayalam', async () => {
  localStorage.setItem('lang', 'ml');
  const u = user();
  render(<App store={fakeStore([...morning, sale])} worker />);
  await u.click(screen.getByRole('button', { name: 'ദിവസം' }));
  await u.click(screen.getByText('അക്കൗണ്ടന്റിന് (Excel)'));
  await u.click(screen.getByRole('button', { name: 'Excel ഡൗൺലോഡ് ചെയ്യുക' }));
  expect(written.sheets[2].data[3][2].value).toBe('Chicken');
});

test("owner's Month tab: the month's totals, a line per day (tap one to open it), and the Excel download", async () => {
  const u = user();
  const store = fakeStore([
    { date: '2025-12-30', type: 'opening', amount: 500 },
    { date: '2025-12-30', type: 'payout', amount: 100, label: 'tea' },
    { date: '2025-12-31', ...sale, mode: 'gpay' },
    ...morning,
    sale,
    { ...sale, amount: 300, mode: 'credit', customer: 'Customer A' },
  ]);
  render(<App store={store} worker={false} />);
  await u.click(screen.getByRole('button', { name: 'Month' }));
  expect(screen.getByRole('heading', { name: 'January 2026' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Next month' }).disabled).toBe(true);
  const figure = (label) => [...document.querySelectorAll('.figure')].find((f) => f.querySelector('small').textContent === label).querySelector('strong').textContent;
  expect(figure('Sales')).toBe('₹620');
  expect(figure('Credit given')).toBe('₹300');
  expect(figure('Cash in hand')).toBe('₹1,320');
  expect(document.querySelector('.owed').textContent).toContain('₹300');

  await u.click(screen.getByRole('button', { name: 'Previous month' }));
  expect(screen.getByRole('heading', { name: 'December 2025' })).toBeTruthy();
  const rows = [...document.querySelectorAll('table.days tbody tr')].map((r) => [...r.cells].map((c) => c.textContent));
  expect(rows).toEqual([['30', '₹0', '₹100', '₹400'], ['31', '₹320', '₹0', '₹400']]);
  expect(figure('GPay')).toBe('₹320');
  await u.click(screen.getByRole('button', { name: 'Previous month' }));
  expect(screen.getByText('Nothing entered for this day yet.')).toBeTruthy();
  await u.click(screen.getByRole('button', { name: 'Next month' }));
  expect(document.querySelector('details.excel')).toBeTruthy();

  await u.click(screen.getByText('31', { selector: 'td' }));
  expect(within(screen.getByRole('navigation')).getByRole('button', { name: 'Day' }).className).toBe('on');
  expect(labelled('Date').querySelector('input').value).toBe('2025-12-31');
});

test('Settings: the UPI ID is checked and saved; empty is allowed', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await u.click(screen.getByRole('button', { name: 'Settings' }));
  await u.click(screen.getByText('Shop settings'));
  const upi = within(labelled(/Your UPI ID/)).getByRole('textbox');
  await u.type(upi, 'not a upi');
  await u.click(within(document.querySelector('details[open]')).getByRole('button', { name: 'Save' }));
  expect(screen.getByText(/Your UPI ID, shown on credit reminders/, { selector: 'li' })).toBeTruthy();
  await u.clear(upi);
  await u.type(upi, ' 9876543210@okaxis ');
  await u.click(within(document.querySelector('details[open]')).getByRole('button', { name: 'Save' }));
  expect(store.saveSettings).toHaveBeenLastCalledWith(expect.objectContaining({ upiId: '9876543210@okaxis' }));
});
