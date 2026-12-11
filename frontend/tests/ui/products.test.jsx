// @vitest-environment jsdom
// Settings → Products: add eggs, sell them, rename and hide products, and the unit lock.
import { test, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import App from '../../src/ui/App.jsx';
import { fakeStore, morning, user, pick, strip } from './helpers.js';

const eggs = { en: 'Eggs', ml: 'മുട്ട', unit: 'packet', unitEn: 'egg', unitMl: 'മുട്ട', hidden: false, order: 1 };
const productsCard = () => within(screen.getByText('Products', { selector: 'strong' }).closest('.card'));
const openSettings = (u) => u.click(screen.getByRole('button', { name: 'Settings' }));
const saleForm = () => within(document.querySelector('form'));

test('add a product counted by the piece: saved with the settings, then sold like any other', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await openSettings(u);
  const card = productsCard();
  expect(card.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
    expect.stringContaining('Chicken'), expect.stringContaining('Meat'), expect.stringContaining('Ellu'), expect.stringContaining('Masala'),
  ]);

  await u.click(card.getByRole('button', { name: 'Add a product' }));
  await u.click(card.getByRole('button', { name: 'Add' }));
  expect(card.getByText('Write a name')).toBeTruthy();
  expect(store.saveSettings).not.toHaveBeenCalled();

  await u.type(card.getByLabelText('Name in Malayalam'), 'മുട്ട');
  await u.type(card.getByLabelText('Name in English'), 'Eggs');
  await u.click(card.getByRole('radio', { name: 'By count' }));
  await u.type(card.getByLabelText(/called, in English/), 'egg');
  await u.click(card.getByRole('button', { name: 'Add' }));
  expect(store.saveSettings).toHaveBeenCalledTimes(1);
  const { products } = store.saveSettings.mock.calls[0][0];
  expect(Object.keys(products)).toEqual(['chicken', 'meat', 'ellu', 'masala', 'eggs']); // the whole list is sent
  expect(products.eggs).toEqual({ en: 'Eggs', ml: 'മുട്ട', unit: 'packet', unitEn: 'egg', unitMl: 'egg', hidden: false, order: 1 });
  expect(productsCard().getByText('Eggs')).toBeTruthy();

  // Sell it: the Sale form offers it, counted in its own word, priced from its rate
  await u.click(screen.getByRole('button', { name: 'Sale' }));
  await u.click(saleForm().getByRole('button', { name: 'Eggs' }));
  expect(screen.queryByText('Kg', { selector: 'label' })).toBeNull();
  await u.click(pick('egg', 3));
  await u.type(screen.getByLabelText(/Amount paid/), '21');
  await u.click(screen.getByRole('button', { name: 'Save', exact: true }));
  expect(store.addEntry.mock.calls.at(-1)[0]).toMatchObject({ type: 'sale', product: 'eggs', packets: 3, amount: 21, kg: null });
});

test('an added product by weight is sold in kg and grams, and has its own rate box', async () => {
  const u = user();
  const store = fakeStore([...morning, { type: 'rate', product: 'honey', amount: 500 }], { products: { honey: { en: 'Honey', ml: 'തേൻ', unit: 'kg', order: 1 } } });
  render(<App store={store} worker />);
  await u.click(saleForm().getByRole('button', { name: 'Honey' }));
  await u.click(pick('Kg', 1));
  await u.type(within(screen.getByText('Grams', { selector: 'label' })).getByRole('textbox'), '250');
  expect(screen.getByLabelText(/Amount paid/).value).toBe('620'); // 1.25 kg × ₹500 = ₹625, rounded down
  expect(strip().getByText('₹500/kg')).toBeTruthy();
  expect(within(screen.getByText("Today's rates").closest('details')).getByText('Honey')).toBeTruthy();
});

test('stock of an added product: received, corrected, and shown in its own word', async () => {
  const u = user();
  const store = fakeStore(morning, { products: { eggs } });
  render(<App store={store} worker />);
  await u.click(screen.getByRole('button', { name: 'Stock' }));
  await u.click(within(document.querySelector('form')).getByRole('button', { name: 'Eggs' }));
  await u.type(within(screen.getByText('egg', { selector: 'label' })).getByRole('textbox'), '90');
  await u.click(screen.getByRole('button', { name: 'Save' }));
  expect(store.addEntry.mock.calls.at(-1)[0]).toMatchObject({ type: 'delivery', product: 'eggs', packets: 90 });
  expect(strip().getByText('Left 90 egg')).toBeTruthy();
});

test('rename a built-in product: the new names show everywhere, old entries still count', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await openSettings(u);
  const card = productsCard();
  await u.click(card.getByRole('button', { name: 'Edit Chicken' }));
  expect(card.getByLabelText('Name in Malayalam').value).toBe('കോഴി');
  expect(card.getByLabelText('Name in English').value).toBe('Chicken');
  expect(card.getByText('Chicken is always counted in birds and kg.')).toBeTruthy();
  const en = card.getByLabelText('Name in English');
  await u.clear(en);
  await u.type(en, 'Broiler');
  await u.click(card.getByRole('button', { name: 'Save' }));
  expect(store.saveSettings.mock.calls[0][0].products.chicken).toMatchObject({ en: 'Broiler', ml: 'കോഴി', unit: 'kg' });
  await u.click(screen.getByRole('button', { name: 'Sale' }));
  expect(strip().getByText('Broiler')).toBeTruthy();
  expect(strip().getByText('Left 10 Birds, 20 kg')).toBeTruthy();
});

test('saving a built-in product unchanged keeps its usual names (so they still follow the language)', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await openSettings(u);
  await u.click(productsCard().getByRole('button', { name: 'Edit Meat' }));
  await u.click(productsCard().getByRole('checkbox', { name: 'Not sold now (hide it)' }));
  await u.click(productsCard().getByRole('button', { name: 'Save' }));
  const meat = store.saveSettings.mock.calls[0][0].products.meat;
  expect(meat).toEqual({ unit: 'kg', hidden: true, order: 0 });
});

test('hide a product: gone from the Sale form, the rates and the strip; shown again when unhidden', async () => {
  const u = user();
  const store = fakeStore([...morning, { type: 'rate', product: 'meat', amount: 460 }]);
  render(<App store={store} worker />);
  expect(saleForm().getByRole('button', { name: 'Meat' })).toBeTruthy();

  await openSettings(u);
  await u.click(productsCard().getByRole('button', { name: 'Edit Meat' }));
  await u.click(productsCard().getByRole('checkbox', { name: 'Not sold now (hide it)' }));
  await u.click(productsCard().getByRole('button', { name: 'Save' }));
  expect(productsCard().getByText(/hidden/)).toBeTruthy();

  await u.click(screen.getByRole('button', { name: 'Sale' }));
  expect(saleForm().queryByRole('button', { name: 'Meat' })).toBeNull();
  expect(strip().queryByText('Meat')).toBeNull();
  expect(within(screen.getByText("Today's rates").closest('details')).queryByText('Meat')).toBeNull();

  await openSettings(u);
  await u.click(productsCard().getByRole('button', { name: 'Edit Meat' }));
  await u.click(productsCard().getByRole('checkbox', { name: 'Not sold now (hide it)' }));
  await u.click(productsCard().getByRole('button', { name: 'Save' }));
  await u.click(screen.getByRole('button', { name: 'Sale' }));
  expect(saleForm().getByRole('button', { name: 'Meat' })).toBeTruthy();
});

test('how it is sold can change only while the product has no entries', async () => {
  const u = user();
  const store = fakeStore([...morning, { type: 'sale', product: 'meat', kg: 1, amount: 460 }]);
  render(<App store={store} worker />);
  await openSettings(u);
  await u.click(productsCard().getByRole('button', { name: 'Edit Meat' }));
  expect(productsCard().getByText(/cannot change: it already has entries/)).toBeTruthy();
  expect(productsCard().queryByRole('radio')).toBeNull();
  await u.click(productsCard().getByRole('button', { name: 'Cancel' }));

  await u.click(productsCard().getByRole('button', { name: 'Edit Ellu' }));
  await u.click(productsCard().getByRole('radio', { name: 'By count' }));
  await u.type(productsCard().getByLabelText(/called, in English/), 'pack');
  await u.click(productsCard().getByRole('button', { name: 'Save' }));
  expect(store.saveSettings.mock.calls[0][0].products.ellu).toMatchObject({ unit: 'packet', unitEn: 'pack' });
  await u.click(screen.getByRole('button', { name: 'Stock' }));
  await u.click(within(document.querySelector('form')).getByRole('button', { name: 'Ellu' }));
  expect(screen.getByText('pack', { selector: 'label' })).toBeTruthy();
});

test('owner sees added products on the Day screen with their own names', () => {
  const store = fakeStore([...morning, { type: 'count', product: 'eggs', packets: 30 }, { type: 'sale', product: 'eggs', packets: 6, amount: 42 }], { products: { eggs } });
  render(<App store={store} worker={false} />);
  expect(screen.getByRole('heading', { name: 'Eggs' })).toBeTruthy();
  const tile = screen.getByRole('heading', { name: 'Eggs' }).closest('.tile');
  expect(within(tile).getByText('6 egg')).toBeTruthy(); // sold
  expect(within(tile).getByText('₹42')).toBeTruthy();
  expect(within(tile).getByText('24 egg')).toBeTruthy(); // left
});

test('Malayalam: added products use their Malayalam names', () => {
  localStorage.setItem('lang', 'ml');
  render(<App store={fakeStore(morning, { products: { eggs } })} worker />);
  expect(saleForm().getByRole('button', { name: 'മുട്ട' })).toBeTruthy();
});
