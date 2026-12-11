// Products: the built-in four, the ones Alex adds, renames, hiding, and how they are counted.
import { test, expect } from 'vitest';
import { mergeProducts, productIds, newProductId, PRODUCTS, MAX_PRODUCTS } from '../../src/core/products.js';
import { computeLedger, checkEntry, normalizeEntry, rateLookup, mergeSettings, suggestAmount } from '../../src/core/ledger.js';
import { quantity, changeText } from '../../src/core/format.js';
import { daySummary } from '../../src/core/message.js';
import { makeT } from '../../src/ui/i18n.js';

const eggs = { en: 'Eggs', ml: 'മുട്ട', unit: 'packet', unitEn: 'egg', unitMl: 'എണ്ണം', order: 2 };
const honey = { en: 'Honey', unit: 'kg', order: 1 };

test('nothing saved: the four built-in products, in order', () => {
  const p = mergeProducts(undefined);
  expect(Object.keys(p)).toEqual(Object.keys(PRODUCTS));
  expect(p.chicken).toMatchObject({ live: true, unit: 'kg', startRate: 160, builtin: true, hidden: false, names: null });
});

test('added products come after the built-in ones, in the order they were added', () => {
  const p = mergeProducts({ eggs, honey });
  expect(Object.keys(p)).toEqual([...Object.keys(PRODUCTS), 'honey', 'eggs']);
  expect(p.eggs).toMatchObject({ live: false, unit: 'packet', startRate: null, builtin: false, names: { en: 'Eggs', ml: 'മുട്ട' }, unitNames: { en: 'egg', ml: 'എണ്ണം' } });
  expect(p.honey).toMatchObject({ unit: 'kg', names: { en: 'Honey', ml: 'Honey' }, unitNames: null }); // one name: used for both
});

test('a bad product is ignored, the rest still load', () => {
  const p = mergeProducts({
    'Bad Id': eggs, noname: { unit: 'kg' }, nounit: { en: 'X' }, weird: { en: 'X', unit: 'litre' }, long: { en: 'x'.repeat(41), unit: 'kg' },
    notobject: 'eggs', honey,
  });
  expect(Object.keys(p)).toEqual([...Object.keys(PRODUCTS), 'honey']);
});

test('built-in products can be renamed and hidden; their unit can change, except chicken', () => {
  const p = mergeProducts({
    meat: { en: 'Beef cuts', ml: 'പോത്തിറച്ചി', hidden: true },
    ellu: { unit: 'packet', unitEn: 'pack' },
    chicken: { unit: 'packet', hidden: true },
  });
  expect(p.meat).toMatchObject({ names: { en: 'Beef cuts', ml: 'പോത്തിറച്ചി' }, hidden: true, unit: 'kg' });
  expect(p.ellu).toMatchObject({ unit: 'packet', unitNames: { en: 'pack', ml: 'pack' }, startRate: null });
  expect(p.chicken).toMatchObject({ unit: 'kg', live: true, hidden: true, startRate: 160 });
});

test('hidden products are left out of the list offered for new entries', () => {
  const p = mergeProducts({ ellu: { hidden: true }, eggs });
  expect(productIds(p)).toEqual(['chicken', 'meat', 'masala', 'eggs']);
  expect(productIds(p, { hidden: true })).toEqual(['chicken', 'meat', 'ellu', 'masala', 'eggs']);
});

test(`at most ${MAX_PRODUCTS} products`, () => {
  const many = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`p${i}`, { en: `P${i}`, unit: 'kg', order: i }]));
  expect(Object.keys(mergeProducts(many))).toHaveLength(MAX_PRODUCTS);
});

test('a new product id comes from its name and is never reused', () => {
  const p = mergeProducts({ eggs });
  expect(newProductId('Duck Eggs', p)).toBe('duck_eggs');
  expect(newProductId('Eggs', p)).toBe('eggs_2');
  expect(newProductId('മുട്ട', p)).toBe('item');
  expect(newProductId('Chicken', p)).toBe('chicken_2');
});

test('labels: names and units of added and renamed products, in both languages', () => {
  const products = mergeProducts({ eggs, honey, meat: { en: 'Buffalo', ml: 'പോത്തിറച്ചി' } });
  const en = makeT('en', products);
  const ml = makeT('ml', products);
  expect([en('product_eggs'), ml('product_eggs')]).toEqual(['Eggs', 'മുട്ട']);
  expect([en('count_eggs'), en('per_eggs'), ml('per_eggs')]).toEqual(['egg', '₹/egg', '₹/എണ്ണം']);
  expect([en('count_masala'), en('per_masala'), en('per_honey'), en('count_honey')]).toEqual(['Packets', '₹/packet', '₹/kg', 'kg']);
  expect([en('product_meat'), ml('product_meat'), en('product_chicken')]).toEqual(['Buffalo', 'പോത്തിറച്ചി', 'Chicken']);
  expect(en('product_unknown')).toBe('product_unknown');
  expect(quantity('eggs', { packets: 30 }, en)).toBe('30 egg');
  expect(changeText('eggs', { birds: 0, packets: -6, kg: 0 }, en)).toBe('−6 egg');
});

test('an added product is checked, priced and counted like the built-in ones', () => {
  const settings = mergeSettings({ products: { eggs } });
  expect(checkEntry(normalizeEntry({ date: '2026-01-01', type: 'sale', product: 'eggs', packets: 6, amount: 42 }), { settings }).errors).toEqual([]);
  expect(checkEntry(normalizeEntry({ date: '2026-01-01', type: 'sale', product: 'eggs', packets: 6, amount: 42 })).errors[0].message).toMatch(/unknown product "eggs"/);
  expect(checkEntry(normalizeEntry({ date: '2026-01-01', type: 'sale', product: 'eggs', kg: 1, amount: 42 }), { settings }).errors.map((e) => e.field)).toContain('packets');

  const entries = [
    { date: '2026-01-01', type: 'opening', amount: 0 },
    { date: '2026-01-01', type: 'rate', product: 'eggs', amount: 7 },
    { date: '2026-01-01', type: 'count', product: 'eggs', packets: 90 },
    { date: '2026-01-01', type: 'sale', product: 'eggs', packets: 12, amount: 84 },
  ];
  expect(rateLookup(entries, settings)('2026-01-01', 'eggs')).toBe(7);
  expect(suggestAmount(12, 7, 'packet')).toBe(84);
  const day = computeLedger(entries, settings).days[0];
  expect(day.products.eggs.close.packets).toBe(78);
  expect(day.close.cash).toBe(84);
  expect(computeLedger(entries).rejected).toHaveLength(3); // without the product list, egg entries are not understood
});

test('the WhatsApp message lists added products, and skips hidden ones on a quiet day', () => {
  const settings = mergeSettings({ products: { eggs, ellu: { hidden: true } } });
  const t = makeT('en', settings.products);
  const day = computeLedger([
    { date: '2026-01-01', type: 'opening', amount: 0 },
    { date: '2026-01-01', type: 'count', product: 'eggs', packets: 30 },
    { date: '2026-01-01', type: 'rate', product: 'eggs', amount: 7 },
    { date: '2026-01-01', type: 'sale', product: 'eggs', packets: 6, amount: 42 },
  ], settings).days[0];
  const text = daySummary(day, t);
  expect(text).toContain('*Eggs* (rate ₹7/egg)');
  expect(text).toContain('− Sold: 6 egg = ₹42');
  expect(text).toContain('= Left: *24 egg*');
  expect(text).not.toContain('Ellu');
  expect(text).toContain('*Masala* Left:');
});
