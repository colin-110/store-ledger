// @vitest-environment jsdom
// The menu (four tabs and the ⚙), and fixing a wrong entry from the Day tab.
import { test, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import App from '../../src/ui/App.jsx';
import { fakeStore, morning, user, labelled } from './helpers.js';

const box = (label) => within(labelled(label)).getByRole('textbox');
const reason = () => within(labelled('What for')).getByRole('combobox'); // type-or-pick box
const openDay = (u) => u.click(screen.getByRole('button', { name: 'Day' }));
const sale = { type: 'sale', product: 'chicken', birds: 1, kg: 1.5, amount: 240, mode: 'cash' };

test('the menu: four tabs, Settings is the ⚙ in the header, and Settings is a list of seven rows', async () => {
  const u = user();
  render(<App store={fakeStore(morning)} worker />);
  const tabs = within(screen.getByRole('navigation')).getAllByRole('button').map((b) => b.textContent);
  expect(tabs).toEqual(['Sale', 'Stock', 'Money', 'Day']);
  const gear = within(document.querySelector('header')).getByRole('button', { name: 'Settings' });
  await u.click(gear);
  expect(gear.className).toContain('on');
  expect([...document.querySelectorAll('details.section > summary')].map((s) => s.textContent)).toEqual(
    ['Opening cash', 'Correct stock', 'Old credit', "Today's rates", 'Products', 'Shop settings', 'Import'],
  );
  expect([...document.querySelectorAll('details.section')].every((d) => d.getAttribute('name') === 'settings')).toBe(true);
});

test('Money shows who owes; Day has the earlier days folded below', async () => {
  const u = user();
  render(<App store={fakeStore([...morning, { ...sale, mode: 'credit', customer: 'Customer B' }])} worker />);
  await u.click(screen.getByRole('button', { name: 'Money' }));
  expect(screen.getByText('Customer B')).toBeTruthy();
  await openDay(u);
  expect(screen.getByText('History').closest('details')).toBeTruthy();
});

test('Edit opens the sale filled in (kg split back into kg and grams); Save changes it in place', async () => {
  const u = user();
  const store = fakeStore([...morning, sale]);
  render(<App store={store} worker />);
  await openDay(u);
  // Only entries from the forms can be edited: rates and opening cash are changed in Settings
  expect(screen.getAllByRole('button', { name: 'Edit' })).toHaveLength(1);
  await u.click(screen.getByRole('button', { name: 'Edit' }));
  expect(screen.getByText('Edit: Sale')).toBeTruthy();
  expect(document.getElementById('sale-birds').value).toBe('1');
  expect(document.getElementById('sale-kgWhole').value).toBe('1');
  expect(box('Grams').value).toBe('500');
  expect(box(/Amount paid/).value).toBe('240'); // the saved amount, not a new suggestion
  expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull(); // its own Edit button is hidden while open

  await u.clear(box(/Amount paid/));
  await u.type(box(/Amount paid/), '250');
  await u.click(within(document.querySelector('.entries form')).getByRole('button', { name: 'Save' }));
  expect(store.updateEntry).toHaveBeenCalledWith('e4', {
    product: 'chicken', birds: 1, packets: null, kg: 1.5, amount: 250, mode: 'cash', customer: null, label: null, note: null,
  });
  expect(store.addEntry).not.toHaveBeenCalled();
  expect(document.querySelector('.entries form')).toBeNull();
  expect(screen.getByRole('heading', { level: 2 }).textContent).toContain('₹1,250');
});

test('Cancel closes the form and changes nothing; a bad change is refused with the reason', async () => {
  const u = user();
  const store = fakeStore([...morning, { type: 'payout', amount: 50, label: 'tea' }]);
  render(<App store={store} worker />);
  await openDay(u);
  await u.click(screen.getByRole('button', { name: 'Edit' }));
  expect(reason().value).toBe('tea');
  await u.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(document.querySelector('.entries form')).toBeNull();

  await u.click(screen.getByRole('button', { name: 'Edit' }));
  await u.clear(reason());
  await u.click(within(document.querySelector('.entries form')).getByRole('button', { name: 'Save' }));
  expect(screen.getByText('Write what it was for')).toBeTruthy();
  expect(store.updateEntry).not.toHaveBeenCalled();
});

test('a stock correction opens with its own figures, not what is on paper now', async () => {
  const u = user();
  const store = fakeStore([...morning, { type: 'count', product: 'chicken', birds: 9, kg: 18 }]);
  render(<App store={store} worker />);
  await openDay(u);
  await u.click(screen.getByRole('button', { name: 'Edit' }));
  expect(box('Birds').value).toBe('9');
  expect(screen.queryByText(/On paper now/)).toBeNull();
  await u.clear(box('Birds'));
  await u.type(box('Birds'), '8');
  await u.click(within(document.querySelector('.entries form')).getByRole('button', { name: 'Save' }));
  expect(store.updateEntry).toHaveBeenCalledWith('e4', expect.objectContaining({ product: 'chicken', birds: 8, kg: 18 }));
});

test('a change the backend refuses is shown under the entries', async () => {
  const u = user();
  const store = fakeStore([...morning, sale]);
  store.updateEntry.mockRejectedValueOnce(new Error('403 not allowed'));
  render(<App store={store} worker />);
  await openDay(u);
  await u.click(screen.getByRole('button', { name: 'Edit' }));
  await u.click(within(document.querySelector('.entries form')).getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('403 not allowed')).toBeTruthy();
});
