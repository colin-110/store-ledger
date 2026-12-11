// @vitest-environment jsdom
// Screen tests: the real App with an in-memory store in place of Firestore, and the clock fixed to one day.
import { test, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import App from '../../src/ui/App.jsx';
import { TODAY, fakeStore, morning, user, labelled, pick } from './helpers.js';

test('Alex: the day starts with the rates, and nothing else until they are saved', async () => {
  const u = user();
  const store = fakeStore([{ type: 'opening', amount: 1000 }]);
  render(<App store={store} worker />);

  expect(screen.getByText("Today's rates")).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Sale' })).toBeNull();

  // Every box empty: asked for at least one
  for (const box of screen.getAllByRole('textbox')) await u.clear(box);
  await u.click(screen.getByRole('button', { name: 'Save rates' }));
  expect(screen.getByText('Enter at least one rate')).toBeTruthy();
  expect(store.addEntry).not.toHaveBeenCalled();

  // One rate typed: saved, and the entry screens open
  await u.type(screen.getAllByRole('textbox')[0], '170');
  await u.click(screen.getByRole('button', { name: 'Save rates' }));
  expect(store.addEntry).toHaveBeenCalledTimes(1);
  expect(store.addEntry.mock.calls[0][0]).toMatchObject({ date: TODAY, type: 'rate', product: 'chicken', amount: 170, source: 'app' });
  expect(await screen.findByRole('button', { name: 'Sale' })).toBeTruthy();
});

test('owner: read-only, never asked for rates, no entry tabs and no delete', async () => {
  const u = user();
  render(<App store={fakeStore([{ type: 'opening', amount: 1000 }, { type: 'payout', amount: 100, label: 'tea' }])} worker={false} />);
  const tabs = within(screen.getByRole('navigation')).getAllByRole('button').map((b) => b.textContent);
  expect(tabs).toEqual(['Day', 'Month', 'Credit']);
  expect(screen.queryByText("Today's rates")).toBeNull();
  expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Send to owner on WhatsApp' })).toBeNull();
  await u.click(screen.getByText('History')); // the fold under the day
  expect(screen.getAllByText(/900/).length).toBeGreaterThan(0);
});

test('top strip shows the rate, the stock left and the cash in hand', () => {
  render(<App store={fakeStore(morning)} worker />);
  const strip = document.querySelector('.strip');
  expect(within(strip).getByText('₹160/kg')).toBeTruthy();
  expect(within(strip).getByText('Left 10 Birds, 20 kg')).toBeTruthy();
  expect(within(strip).getByText('Cash in hand: ₹1,000')).toBeTruthy();
});

test('sale: kg and grams are joined, the amount is suggested from the rate, and the entry is saved', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);

  await u.click(pick('Birds', 1));
  await u.click(pick('Kg', 2));
  await u.type(within(labelled('Grams')).getByRole('textbox'), '850');
  expect(screen.getByText('= 2.85 kg')).toBeTruthy();
  // 2.85 kg × ₹160 = ₹456, rounded down to ₹450
  expect(screen.getByLabelText(/Amount paid/).value).toBe('450');

  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(store.addEntry).toHaveBeenCalledTimes(1);
  expect(store.addEntry.mock.calls[0][0]).toMatchObject({ date: TODAY, type: 'sale', product: 'chicken', birds: 1, kg: 2.85, amount: 450, mode: 'cash', source: 'app' });
  expect(screen.getByText('Saved')).toBeTruthy();
  // The strip follows straight away
  expect(within(document.querySelector('.strip')).getByText('Left 9 Birds, 17.15 kg')).toBeTruthy();
});

test('sale: a bad grams value is not saved', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await u.click(pick('Birds', 1));
  await u.type(within(labelled('Grams')).getByRole('textbox'), '1500');
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByText(/grams 0 to 999/)).toBeTruthy();
  expect(store.addEntry).not.toHaveBeenCalled();
});

test('sale: a very big sale asks once before saving', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await u.type(within(labelled('Birds')).getByRole('textbox'), '25');
  await u.type(within(labelled('Kg')).getByRole('textbox'), '4');
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByText('Please check:')).toBeTruthy();
  expect(store.addEntry).not.toHaveBeenCalled();
  await u.click(screen.getByRole('button', { name: 'Save anyway' }));
  expect(store.addEntry).toHaveBeenCalledTimes(1);
  expect(store.addEntry.mock.calls[0][0]).toMatchObject({ birds: 25 });
});

test('payout: a reason is needed before it is saved', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await u.click(screen.getByRole('button', { name: 'Money' }));
  await u.type(screen.getByLabelText('Amount (₹)'), '700');
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByText('Write what it was for')).toBeTruthy();
  expect(store.addEntry).not.toHaveBeenCalled();

  await u.type(screen.getByLabelText('What for'), 'Gokulam');
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(store.addEntry.mock.calls[0][0]).toMatchObject({ type: 'payout', amount: 700, label: 'Gokulam' });
  expect(within(document.querySelector('.strip')).getByText('Cash in hand: ₹300')).toBeTruthy();
});

test('correct stock: starts at what is on paper and shows the change', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await u.click(screen.getByRole('button', { name: 'Stock' }));
  await u.click(screen.getByRole('button', { name: 'Correct stock' }));

  const birds = within(labelled('Birds')).getByRole('textbox');
  const kg = within(labelled('Weight (kg)')).getByRole('textbox');
  expect([birds.value, kg.value]).toEqual(['10', '20']);
  expect(screen.getByText(/On paper now: 10 Birds, 20 kg/)).toBeTruthy();

  await u.click(within(labelled('Birds')).getByRole('button', { name: 'down' }));
  await u.clear(kg);
  await u.type(kg, '19.5');
  expect(screen.getByText(/Change: −1 Birds, −0.5 kg/)).toBeTruthy();

  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(store.addEntry.mock.calls[0][0]).toMatchObject({ type: 'count', product: 'chicken', birds: 9, kg: 19.5 });
});

test('Day screen: cash in hand, stock changes, and delete needs two taps', async () => {
  const u = user();
  const store = fakeStore([...morning, { type: 'count', product: 'chicken', birds: 9 }]);
  render(<App store={store} worker />);
  await u.click(screen.getByRole('button', { name: 'Day' }));

  expect(screen.getByRole('heading', { level: 2 }).textContent).toContain('₹1,000');
  // The correction shows as a note on the chicken tile, with what changed; Left shows the result
  expect(screen.getByText('Stock changed −1 Birds')).toBeTruthy();
  const left = screen.getByText('Left', { selector: '.figure small' }).closest('.figure');
  expect(left.textContent).toContain('9 Birds');

  // Tapping an entry opens it; Delete needs a second tap
  await u.click(screen.getByRole('button', { name: /^Opening\s*₹1,000/ }));
  await u.click(screen.getByRole('button', { name: 'Delete' }));
  expect(store.deleteEntry).not.toHaveBeenCalled();
  await u.click(screen.getByRole('button', { name: 'Tap again to delete' }));
  expect(store.deleteEntry).toHaveBeenCalledWith('e1');
});

test('language switch changes the labels', async () => {
  const u = user();
  render(<App store={fakeStore(morning)} worker />);
  await u.click(screen.getByRole('button', { name: 'മലയാളം' }));
  expect(screen.queryByRole('button', { name: 'Sale' })).toBeNull();
  expect(localStorage.getItem('lang')).toBe('ml');
});

test('without a configured store the page says what is missing', () => {
  render(<App store={{ configured: false }} worker />);
  expect(screen.getByText(/Copy .env.example/)).toBeTruthy();
});
