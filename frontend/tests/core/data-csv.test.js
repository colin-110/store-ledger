// The real ledger pages in data.csv: every row is understood and the totals Alex wrote by hand match.
import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseCsv } from '../../src/core/csv.js';
import { computeLedger, stockOn } from '../../src/core/ledger.js';

const ledger = computeLedger(parseCsv(readFileSync(new URL('../../../data.csv', import.meta.url), 'utf8')));
const day = (date) => ledger.days.find((d) => d.date === date);

test('no row is rejected and no handwritten total disagrees', () => {
  expect(ledger.rejected).toEqual([]);
  for (const d of ledger.days) expect(d.mismatches, d.date).toEqual([]);
});

test('1 Dec: chicken sales, stock left and cash in hand', () => {
  const d = day('2026-12-01');
  expect(d.products.chicken.sold).toMatchObject({ birds: 23, kg: 50.25, amount: 7930 });
  expect(d.products.chicken.close).toMatchObject({ birds: 24, kg: 31.15 });
  expect(d.money.payoutsTotal + d.money.gpayTotal).toBe(9250); // the right-hand side of the page
  expect(d.close.cash).toBe(9090);
});

test('2 Dec: delivery, sales, credit paid back and cash in hand', () => {
  const d = day('2026-12-02');
  expect(d.products.chicken.delivered).toMatchObject({ birds: 36, kg: 82 });
  expect(d.products.chicken.sold).toMatchObject({ birds: 16, kg: 35, amount: 5530 });
  expect(d.products.chicken.close).toMatchObject({ birds: 44, kg: 78.15 });
  expect(d.products.meat.close.kg).toBe(3);
  expect(d.money.creditPaidCash).toBe(380);
  expect(d.close.cash).toBe(9210);
});

test('stockOn gives the last known figure for a later date', () => {
  expect(stockOn(ledger, '2026-12-05', 'chicken')).toMatchObject({ birds: 44, kg: 78.15 });
  expect(stockOn(ledger, '2026-11-30', 'chicken')).toEqual({ birds: 0, packets: 0, kg: 0 });
});
