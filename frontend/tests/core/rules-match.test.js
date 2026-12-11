// firestore.rules and src/core/ledger.js must agree on the entry types, products, payment modes and fields.
// (The rules themselves are run in the Firebase emulator by tests/rules/; this check needs no emulator.)
import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { TYPES, PRODUCTS, MODES } from '../../src/core/ledger.js';
import { COLUMNS } from '../../src/core/csv.js';

const rules = readFileSync(new URL('../../../firestore.rules', import.meta.url), 'utf8');
const listAfter = (marker) => {
  const at = rules.indexOf(marker);
  expect(at, marker).toBeGreaterThan(-1);
  const list = rules.slice(rules.indexOf('[', at) + 1, rules.indexOf(']', at));
  return [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort();
};

test('the rules allow exactly the app\'s entry types', () => {
  expect(listAfter('d.type in')).toEqual([...TYPES].sort());
});
test('the rules accept product ids the way the app makes them', async () => {
  const { PRODUCT_ID, MAX_PRODUCTS } = await import('../../src/core/products.js');
  expect(rules).toContain(`d.product.matches('${PRODUCT_ID.source}')`);
  for (const id of Object.keys(PRODUCTS)) expect(PRODUCT_ID.test(id)).toBe(true);
  expect(rules).toContain(`d.products.size() <= ${MAX_PRODUCTS}`);
});
test('the rules allow exactly the app\'s payment modes', () => {
  expect(listAfter('d.mode in')).toEqual([...MODES].sort());
});
test('the rules allow exactly the CSV columns plus what the app adds when saving', () => {
  expect(listAfter('hasOnly(')).toEqual([...COLUMNS, 'createdAt', 'source', 'line'].sort());
});

test('the rules and the app have the same limits', async () => {
  const { LIMITS } = await import('../../src/core/ledger.js');
  for (const f of ['birds', 'packets', 'kg']) expect(rules).toContain(`d.${f} <= ${LIMITS.stock}`);
  expect(rules).toContain(`d.amount <= ${LIMITS.amount}`);
});

test('the rules allow exactly the settings Alex can change', async () => {
  const { EDITABLE_SETTINGS } = await import('../../src/core/ledger.js');
  const at = rules.indexOf('function validSettings');
  const list = rules.slice(rules.indexOf('hasOnly([', at) + 9, rules.indexOf('])', at));
  expect([...list.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort()).toEqual([...Object.keys(EDITABLE_SETTINGS), 'products'].sort());
});

test('the rules accept UPI IDs the way the app checks them', async () => {
  const { UPI_ID } = await import('../../src/core/ledger.js');
  expect(rules).toContain(`d.upiId.matches('${UPI_ID.source}')`);
});
