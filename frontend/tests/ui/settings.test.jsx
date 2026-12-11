// @vitest-environment jsdom
// The Settings tab: opening cash, stock, old credit, rates and the shop settings, and starting from scratch.
import { test, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import App from '../../src/ui/App.jsx';
import { TODAY, fakeStore, morning, user, pick, strip } from './helpers.js';

const lastSaved = (store) => store.addEntry.mock.calls.at(-1)[0];
const card = (title) => within(screen.getByText(title, { selector: 'strong' }).closest('.card'));
const openSettings = (u) => u.click(screen.getByRole('button', { name: 'Settings' }));
// The top strip is on the Sale tab: look there, then come back to Settings.
const stripSays = async (u, text) => {
  await u.click(screen.getByRole('button', { name: 'Sale' }));
  expect(strip().getByText(text)).toBeTruthy();
  await openSettings(u);
};

test('Settings is on Alex\'s screens only', () => {
  const { unmount } = render(<App store={fakeStore(morning)} worker />);
  expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy();
  unmount();
  render(<App store={fakeStore(morning)} worker={false} />);
  expect(screen.queryByRole('button', { name: 'Settings' })).toBeNull();
});

test('opening cash: set for the day, and changing it updates the same entry', async () => {
  const u = user();
  const store = fakeStore([{ type: 'rate', product: 'chicken', amount: 160 }, { type: 'payout', amount: 100, label: 'tea' }]);
  render(<App store={store} worker />);
  await openSettings(u);
  const cash = card('Opening cash');
  await u.type(cash.getByRole('textbox'), '2500');
  await u.click(cash.getByRole('button', { name: 'Save' }));
  expect(lastSaved(store)).toMatchObject({ date: TODAY, type: 'opening', amount: 2500, product: null });
  await stripSays(u, 'Cash in hand: ₹2,400'); // the earlier payout counts on top of it

  const box = card('Opening cash').getByRole('textbox');
  expect(box.value).toBe('2500');
  await u.clear(box);
  await u.type(box, '3000');
  await u.click(card('Opening cash').getByRole('button', { name: 'Save' }));
  expect(store.updateEntry).toHaveBeenCalledWith('e3', { amount: 3000 });
  expect(store.addEntry).toHaveBeenCalledTimes(1);
  await stripSays(u, 'Cash in hand: ₹2,900');
});

test('opening cash must be a number', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await openSettings(u);
  const cash = card('Opening cash');
  await u.clear(cash.getByRole('textbox'));
  await u.type(cash.getByRole('textbox'), 'abc');
  await u.click(cash.getByRole('button', { name: 'Save' }));
  expect(cash.getByText('amount is not a number')).toBeTruthy();
  expect(store.updateEntry).not.toHaveBeenCalled();
});

test('old credit: adds to what the customer owes, not to sales or cash', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await openSettings(u);
  const credit = card('Old credit');
  await u.type(credit.getByRole('textbox', { name: /Amount owed/ }), '1200');
  await u.click(credit.getByRole('button', { name: 'Save' }));
  expect(credit.getByText('whose credit it is is missing')).toBeTruthy();

  await u.type(credit.getByRole('combobox', { name: 'Customer' }), 'Customer C');
  await u.click(credit.getByRole('button', { name: 'Save' }));
  expect(lastSaved(store)).toMatchObject({ type: 'credit_old', customer: 'Customer C', amount: 1200 });
  await stripSays(u, 'Cash in hand: ₹1,000');

  await u.click(screen.getByRole('button', { name: 'Money' })); // who owes is under Money
  expect(screen.getByText('Customer C')).toBeTruthy();
  expect(screen.getByText('₹1,200')).toBeTruthy();
  await u.click(screen.getByRole('button', { name: 'Day' }));
  expect(screen.getByText('Old credit added')).toBeTruthy();
});

test('stock: corrected from Settings like on the Stock tab', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await openSettings(u);
  const stock = card('Correct stock');
  const [birds, kg] = stock.getAllByRole('textbox');
  expect([birds.value, kg.value]).toEqual(['10', '20']);
  await u.clear(birds);
  await u.type(birds, '12');
  await u.click(stock.getByRole('button', { name: 'Save' }));
  expect(lastSaved(store)).toMatchObject({ type: 'count', product: 'chicken', birds: 12, kg: 20 });
});

test('rates can be changed from Settings too', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await openSettings(u);
  const rates = card("Today's rates");
  const chicken = rates.getAllByRole('textbox')[0];
  await u.clear(chicken);
  await u.type(chicken, '175');
  await u.click(rates.getAllByRole('button', { name: 'Set' })[0]);
  expect(store.updateEntry).toHaveBeenCalledWith('e3', { amount: 175 });
});

test('shop settings: shown as saved, checked, and saved as numbers and fractions', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await openSettings(u);
  const shop = card('Shop settings');
  const name = shop.getByRole('textbox', { name: /Shop name/ });
  expect(name.value).toBe("St. Joseph's Chicken Stall");
  expect(shop.getByRole('textbox', { name: /below this %/ }).value).toBe('60');

  await u.clear(name);
  const birds = shop.getByRole('textbox', { name: /Birds in one sale/ });
  await u.clear(birds);
  await u.type(birds, '2.5');
  await u.click(shop.getByRole('button', { name: 'Save' }));
  expect(shop.getByText('Please check:')).toBeTruthy();
  expect(shop.getByText(/Shop name/, { selector: 'li' })).toBeTruthy();
  expect(shop.getByText(/Birds in one sale/, { selector: 'li' })).toBeTruthy();
  expect(store.saveSettings).not.toHaveBeenCalled();

  await u.type(name, 'Test Stall');
  await u.clear(birds);
  await u.type(birds, '5');
  await u.click(shop.getByRole('checkbox', { name: 'Owner sees ₹/kg' }));
  const low = shop.getByRole('textbox', { name: /below this %/ });
  await u.clear(low);
  await u.type(low, '50');
  await u.click(shop.getByRole('button', { name: 'Save' }));
  expect(store.saveSettings).toHaveBeenCalledWith({
    shopName: 'Test Stall', showRateToOwner: false, maxBirdsPerSale: 5, maxKgPerSale: 10, rateWarnLow: 0.5, rateWarnHigh: 1.4, upiId: '',
  });
});

test('saved limits change when the sale form asks "Save anyway?"', async () => {
  const u = user();
  const store = fakeStore(morning, { maxBirdsPerSale: 2 });
  render(<App store={store} worker />);
  await u.click(pick('Birds', 3));
  await u.click(pick('Kg', 3));
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByText(/3 birds in one sale/)).toBeTruthy();
  expect(store.addEntry).not.toHaveBeenCalled();
});

test('owner does not see ₹/kg when it is turned off; the WhatsApp message uses the saved shop name', async () => {
  const u = user();
  const entries = [...morning, { type: 'sale', product: 'chicken', birds: 1, kg: 2, amount: 320 }];
  const { unmount } = render(<App store={fakeStore(entries, { showRateToOwner: false })} worker={false} />);
  expect(screen.queryByText('₹160/kg')).toBeNull(); // the price per kg on the chicken tile
  unmount();

  const second = render(<App store={fakeStore(entries, { showRateToOwner: true })} worker={false} />);
  expect(screen.getByText('₹160/kg')).toBeTruthy();
  second.unmount();

  const open = vi.spyOn(window, 'open').mockImplementation(() => null);
  render(<App store={fakeStore(entries, { shopName: 'Test Stall' })} worker />);
  await u.click(screen.getByRole('button', { name: 'Day' }));
  await u.click(screen.getByRole('button', { name: 'Send to owner on WhatsApp' }));
  const text = decodeURIComponent(open.mock.calls[0][0].split('?text=')[1]);
  expect(text.split('\n')[0]).toBe('*Test Stall*');
  open.mockRestore();
});

test('starting from scratch: empty database → rates → opening cash, stock, old credit → first sale', async () => {
  const u = user();
  const store = fakeStore([]);
  render(<App store={store} worker />);

  // Morning rates first
  await u.click(screen.getByRole('button', { name: 'Save rates' }));
  await openSettings(u);

  await u.type(card('Opening cash').getByRole('textbox'), '2500');
  await u.click(card('Opening cash').getByRole('button', { name: 'Save' }));

  const stock = card('Correct stock');
  const [birds, kg] = stock.getAllByRole('textbox');
  await u.clear(birds);
  await u.type(birds, '30');
  await u.clear(kg);
  await u.type(kg, '62.5');
  await u.click(stock.getByRole('button', { name: 'Save' }));

  await u.type(card('Old credit').getByRole('combobox', { name: 'Customer' }), 'Customer B');
  await u.type(card('Old credit').getByRole('textbox', { name: /Amount owed/ }), '600');
  await u.click(card('Old credit').getByRole('button', { name: 'Save' }));

  await u.click(screen.getByRole('button', { name: 'Sale' }));
  expect(strip().getByText('Left 30 Birds, 62.5 kg')).toBeTruthy();
  expect(strip().getByText('Cash in hand: ₹2,500')).toBeTruthy();
  await u.click(pick('Birds', 2));
  await u.click(pick('Kg', 2));
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(strip().getByText('Left 28 Birds, 60.5 kg')).toBeTruthy();
  expect(strip().getByText('Cash in hand: ₹2,820')).toBeTruthy();

  await u.click(screen.getByRole('button', { name: 'Money' })); // who owes is under Money
  expect(screen.getByText('Customer B')).toBeTruthy();
  expect(store.all().map((e) => e.type)).toEqual(['rate', 'opening', 'count', 'credit_old', 'sale']);
});
