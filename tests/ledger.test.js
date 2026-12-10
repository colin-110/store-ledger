// Tests for src/ledger.js. Run with: npm test
// The numbers here are small made-up test cases, not shop data. The real data is only in data.csv.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeLedger, checkEntry, normalizeEntry, suggestAmount, toDate, commonValues } from '../src/ledger.js';
import { parseCsv } from '../src/csv.js';

const row = (o) => ({ date: '2026-01-01', ...o });

test('dates: ledger style and ISO both work, nonsense is rejected', () => {
  assert.equal(toDate('1/12/2026'), '2026-12-01');
  assert.equal(toDate('2026-12-1'), '2026-12-01');
  assert.equal(toDate('31/2/2026'), '31/2/2026'); // no 31 February
  const { errors } = checkEntry(normalizeEntry(row({ date: 'yesterday', type: 'payout', amount: 5 })));
  assert.match(errors[0].message, /not understood/);
});

test('one day: stock, cash and credit carry through', () => {
  const { days, creditBalances, rejected } = computeLedger([
    row({ type: 'opening', amount: 1000 }),
    row({ type: 'opening', product: 'chicken', birds: 10, kg: 20 }),
    row({ type: 'sale', birds: 2, kg: 4, amount: 600 }),
    row({ type: 'sale', birds: 1, kg: 2, amount: 300, mode: 'gpay' }),
    row({ type: 'sale', birds: 1, kg: 2, amount: 300, mode: 'credit', customer: 'A' }),
    row({ type: 'death', birds: 1 }),
    row({ type: 'other_income', amount: 50, label: 'liver' }),
    row({ type: 'payout', amount: 100, label: 'wages' }),
    row({ type: 'sale', product: 'mutton', kg: 1, amount: 700 }),
    row({ type: 'opening', product: 'mutton', kg: 5 }),
  ]);
  assert.equal(rejected.length, 0);
  const d = days[0];
  assert.equal(d.products.chicken.close.birds, 10 - 4 - 1);
  assert.equal(d.products.chicken.close.kg, 12); // dead bird has no kg, so it stays on paper
  assert.equal(d.products.mutton.close.kg, 4);
  // cash: 1000 + 600 (cash) + 700 (mutton) + 50 - 100; gpay and credit are not in the drawer
  assert.equal(d.close.cash, 2250);
  assert.deepEqual(creditBalances, [{ customer: 'A', balance: 300 }]);
  assert.ok(d.flags.some((f) => /dead bird/.test(f)));
});

test('next day starts from yesterday, credit paid back reduces what is owed', () => {
  const { days, creditBalances } = computeLedger([
    row({ type: 'opening', amount: 0 }),
    row({ type: 'opening', product: 'chicken', birds: 5, kg: 10 }),
    row({ type: 'sale', birds: 1, kg: 2, amount: 300, mode: 'credit', customer: 'B' }),
    { date: '2026-01-02', type: 'credit_paid', customer: 'B', amount: 200 },
    { date: '2026-01-02', type: 'delivery', birds: 5, kg: 11 },
  ]);
  assert.equal(days[1].open.stock.chicken.birds, 4);
  assert.equal(days[1].products.chicken.close.birds, 9);
  assert.equal(days[1].close.cash, 200);
  assert.deepEqual(creditBalances, [{ customer: 'B', balance: 100 }]);
});

test('old ledger pages: GPay total is taken out of the cash count', () => {
  const { days } = computeLedger([
    row({ type: 'opening', amount: 100 }),
    row({ type: 'sale', birds: 1, kg: 2, amount: 300 }),
    row({ type: 'gpay_total', amount: 120 }),
  ]);
  assert.equal(days[0].close.cash, 280);
});

test('handwritten totals: a wrong total is reported, a right one is not', () => {
  const { days } = computeLedger([
    row({ type: 'opening', amount: 0 }),
    row({ type: 'opening', product: 'chicken', birds: 3, kg: 6 }),
    row({ type: 'sale', birds: 1, kg: 2.05, amount: 320 }),
    row({ type: 'sale', birds: 1, kg: 1.85, amount: 290 }),
    row({ type: 'written_total', label: 'sales', birds: 2, kg: 3.9, amount: 620 }),
    row({ type: 'written_total', label: 'cash', amount: 610 }),
  ]);
  assert.deepEqual(
    days[0].mismatches.map((m) => [m.what, m.field, m.written, m.computed]),
    [['sales', 'amount', 620, 610]]
  );
});

test('bad rows are rejected with a reason and left out of the totals', () => {
  const { rejected, days } = computeLedger([
    row({ type: 'opening', amount: 0 }),
    row({ type: 'sale', birds: 1, kg: 45, amount: 300 }),           // kg typo
    row({ type: 'sale', birds: 1, kg: 2, amount: 300, mode: 'credit' }), // no customer
    row({ type: 'sale', birds: 'two', kg: 2, amount: 300 }),
    row({ type: 'sale', product: 'pork', kg: 1, amount: 300 }),
    row({ type: 'refund', amount: 10 }),
  ]);
  assert.equal(rejected.length, 5);
  assert.equal(days[0].money.sales, 0);
});

test('a sale far from the usual rate is kept but warned about', () => {
  const { days } = computeLedger([row({ type: 'opening', amount: 0 }), row({ type: 'sale', birds: 1, kg: 2, amount: 3000 })]);
  assert.match(days[0].warnings[0].message, /typing mistake/);
});

test('drift is measured when the birds run out, and flagged beyond the limit', () => {
  const { days } = computeLedger([
    row({ type: 'opening', amount: 0 }),
    row({ type: 'opening', product: 'chicken', birds: 2, kg: 9 }),
    row({ type: 'sale', birds: 2, kg: 6, amount: 900 }),
  ]);
  assert.equal(days[0].products.chicken.drift, 3);
  assert.ok(days[0].flags.some((f) => /ran out/.test(f)));
});

test('suggested amount is rounded down to ₹10, none for products without a rate', () => {
  assert.equal(suggestAmount(2.85), 450);
  assert.equal(suggestAmount(2.85, 'meat'), null);
});

test('csv: header, quotes, comments and line numbers', () => {
  const rows = parseCsv('date,type,note\n# a comment\n2026-01-01,payout,"rent, December"\n\n2026-01-02,payout,x\n');
  assert.deepEqual(rows.map((r) => [r.line, r.note]), [[3, 'rent, December'], [5, 'x']]);
});

test('common values come out most frequent first', () => {
  const entries = [2.05, 2.2, 2.05, 1.9, 2.05, 2.2].map((kg) => row({ type: 'sale', birds: 1, kg, amount: 1 }));
  assert.deepEqual(commonValues(entries, 'kg').slice(0, 2), [2.05, 2.2]);
});
