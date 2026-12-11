// Tests for src/core/ledger.js. Run with: npm test
// The numbers here are small made-up test cases, not shop data. The real data is only in data.csv.
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { computeLedger, checkEntry, normalizeEntry, suggestAmount, toDate, commonValues, rateLookup, SETTINGS } from '../../src/core/ledger.js';
import { parseCsv } from '../../src/core/csv.js';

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
    row({ type: 'sale', product: 'ellu', kg: 1, amount: 700 }),
    row({ type: 'opening', product: 'ellu', kg: 5 }),
  ]);
  assert.equal(rejected.length, 0);
  const d = days[0];
  assert.equal(d.products.chicken.close.birds, 10 - 4 - 1);
  assert.equal(d.products.chicken.close.kg, 12); // dead bird has no kg, so it stays on paper
  assert.equal(d.products.ellu.close.kg, 4);
  // cash: 1000 + 600 (cash) + 700 (ellu) + 50 - 100; gpay and credit are not in the drawer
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
    row({ type: 'sale', birds: 1, kg: -2, amount: 300 }),
    row({ type: 'sale', birds: 1, kg: 2, amount: 300, mode: 'credit' }), // no customer
    row({ type: 'sale', birds: 'two', kg: 2, amount: 300 }),
    row({ type: 'sale', product: 'pork', kg: 1, amount: 300 }),
    row({ type: 'refund', amount: 10 }),
  ]);
  assert.equal(rejected.length, 5);
  assert.equal(days[0].money.sales, 0);
});

test('a very big sale is kept, but needs a confirmation', () => {
  const { warnings } = checkEntry(normalizeEntry(row({ type: 'sale', birds: 25, kg: 45, amount: 7200 })));
  assert.deepEqual(warnings.filter((w) => w.confirm).map((w) => w.field), ['birds', 'kg']);
  const { days, rejected } = computeLedger([row({ type: 'opening', amount: 0 }), row({ type: 'sale', birds: 25, kg: 45, amount: 7200 })]);
  assert.equal(rejected.length, 0);
  assert.equal(days[0].money.sales, 7200);
});

test('a sale far from the day\'s rate is kept but needs a confirmation', () => {
  const { days } = computeLedger([row({ type: 'opening', amount: 0 }), row({ type: 'sale', birds: 1, kg: 2, amount: 3000 })]);
  assert.match(days[0].warnings[0].message, /is that right/);
  assert.equal(days[0].warnings[0].confirm, true);
});

test('the day\'s rate carries over until changed, and checks use it', () => {
  const entries = [
    row({ type: 'opening', amount: 0 }),
    row({ type: 'rate', product: 'chicken', amount: 400 }),
    { date: '2026-01-02', type: 'sale', birds: 1, kg: 2, amount: 300 }, // ₹150/kg against ₹400: suspicious
    { date: '2026-01-03', type: 'rate', product: 'chicken', amount: 150 },
    { date: '2026-01-03', type: 'sale', birds: 1, kg: 2, amount: 300 }, // fine at ₹150
  ];
  const rateOn = rateLookup(entries);
  assert.equal(rateOn('2025-12-31', 'chicken'), 160); // before any rate entry: the starting rate
  assert.equal(rateOn('2026-01-02', 'chicken'), 400);
  assert.equal(rateOn('2026-01-02', 'ellu'), null);
  const { days } = computeLedger(entries);
  assert.equal(days[1].products.chicken.rate, 400);
  assert.equal(days[1].warnings.length, 1);
  assert.equal(days[2].warnings.length, 0);
});

test('drift is measured when the birds run out; flagged only if a limit is set', () => {
  const entries = [
    row({ type: 'opening', amount: 0 }),
    row({ type: 'opening', product: 'chicken', birds: 2, kg: 9 }),
    row({ type: 'sale', birds: 2, kg: 6, amount: 900 }),
  ];
  let { days } = computeLedger(entries);
  assert.equal(days[0].products.chicken.drift, 3);
  assert.ok(!days[0].flags.some((f) => /ran out/.test(f)));
  const before = SETTINGS.kgDriftAlert;
  SETTINGS.kgDriftAlert = 2;
  ({ days } = computeLedger(entries));
  SETTINGS.kgDriftAlert = before;
  assert.ok(days[0].flags.some((f) => /ran out/.test(f)));
});

test('suggested amount is rounded down to ₹10, packets are not rounded, none without a rate', () => {
  assert.equal(suggestAmount(2.85, 160), 450);
  assert.equal(suggestAmount(3, 25, 'packet'), 75);
  assert.equal(suggestAmount(2.85, null), null);
});

test('masala is counted in packets, not birds or kg', () => {
  const entries = [
    row({ type: 'opening', amount: 0 }),
    row({ type: 'rate', product: 'masala', amount: 20 }),
    row({ type: 'delivery', product: 'masala', packets: 10 }),
    row({ type: 'sale', product: 'masala', packets: 3, amount: 60 }),
    row({ type: 'sale', product: 'masala', packets: 1, amount: 400 }), // ₹400 a packet against ₹20: ask first
  ];
  const { days, rejected } = computeLedger(entries);
  assert.equal(rejected.length, 0);
  const m = days[0].products.masala;
  assert.deepEqual([m.sold.packets, m.close.packets, m.sold.amount], [4, 6, 460]);
  assert.equal(days[0].warnings.filter((w) => w.confirm).length, 1);
  const bad = (o) => checkEntry(normalizeEntry(row({ type: 'sale', product: 'masala', amount: 20, ...o }))).errors.map((e) => e.field);
  assert.deepEqual(bad({ kg: 1, packets: 1 }), ['kg']);
  assert.deepEqual(bad({}), ['packets']);
  assert.deepEqual(bad({ packets: 1.5 }), ['packets']);
  assert.deepEqual(bad({ birds: 1, packets: 1 }), ['birds']);
});

test('meat sold with no stock entered: sales count, stock left is unknown', () => {
  const { days } = computeLedger([
    row({ type: 'opening', amount: 100 }),
    row({ type: 'sale', product: 'meat', kg: 1, amount: 460 }),
  ]);
  const meat = days[0].products.meat;
  assert.equal(meat.stockKnown, false);
  assert.equal(meat.active, true);
  assert.equal(days[0].close.cash, 560);
  assert.equal(days[0].flags.length, 0);
});

test('credit paid back beyond what the records show is debt from before, not an advance', () => {
  const { creditBalances, creditFromBefore, days } = computeLedger([
    row({ type: 'opening', amount: 0 }),
    row({ type: 'credit_paid', customer: 'C', amount: 380 }),
    { date: '2026-01-02', type: 'sale', birds: 1, kg: 2, amount: 300, mode: 'credit', customer: 'C' },
  ]);
  assert.equal(days[0].close.cash, 380);
  assert.deepEqual(creditFromBefore, [{ customer: 'C', amount: 380 }]);
  assert.deepEqual(creditBalances, [{ customer: 'C', balance: 300 }]); // the old payment does not cancel the new debt
  assert.equal(days[1].creditOutstanding, 300);
});

test('csv: header, quotes, comments and line numbers', () => {
  const rows = parseCsv('date,type,note\n# a comment\n2026-01-01,payout,"rent, December"\n\n2026-01-02,payout,x\n');
  assert.deepEqual(rows.map((r) => [r.line, r.note]), [[3, 'rent, December'], [5, 'x']]);
});

test('common values come out most frequent first', () => {
  const entries = [2.05, 2.2, 2.05, 1.9, 2.05, 2.2].map((kg) => row({ type: 'sale', birds: 1, kg, amount: 1 }));
  assert.deepEqual(commonValues(entries, 'kg').slice(0, 2), [2.05, 2.2]);
});

test('birds still left but paper kg below 0 is flagged', () => {
  const { days } = computeLedger([
    row({ type: 'opening', amount: 0 }),
    row({ type: 'opening', product: 'chicken', birds: 3, kg: 4 }),
    row({ type: 'sale', birds: 2, kg: 4.3, amount: 690 }),
  ]);
  assert.equal(days[0].products.chicken.close.kg, -0.3);
  assert.ok(days[0].flags.some((f) => /below 0/.test(f)));
});

test('a stock correction replaces the paper stock at that moment, and the change is kept', () => {
  const { days } = computeLedger([
    row({ type: 'opening', amount: 0, line: 1 }),
    row({ type: 'opening', product: 'chicken', birds: 10, kg: 20, line: 2 }),
    row({ type: 'sale', birds: 2, kg: 4, amount: 640, line: 3 }),
    row({ type: 'count', product: 'chicken', birds: 8, kg: 15.5, line: 4 }), // paper said 8 birds, 16 kg
    row({ type: 'sale', birds: 1, kg: 2, amount: 320, line: 5 }),            // after the correction
    row({ type: 'count', product: 'masala', packets: 5, line: 6 }),           // masala had nothing on paper
    row({ type: 'count', product: 'meat', kg: 2, line: 7 }),
  ]);
  const c = days[0].products.chicken;
  assert.deepEqual(c.changes.map((x) => x.diff), [{ birds: 0, packets: 0, kg: -0.5 }]);
  assert.deepEqual([c.close.birds, c.close.kg], [7, 13.5]);
  assert.equal(days[0].products.masala.close.packets, 5);
  assert.equal(days[0].products.meat.stockKnown, true);
  assert.equal(days[0].products.meat.close.kg, 2);
});

test('a correction with only kg keeps the birds, and the order of entries decides', () => {
  const entries = [
    row({ type: 'opening', amount: 0, order: 1 }),
    row({ type: 'opening', product: 'chicken', birds: 5, kg: 10, order: 2 }),
    row({ type: 'count', product: 'chicken', kg: 9, order: 4 }),
    row({ type: 'sale', birds: 1, kg: 2, amount: 320, order: 3 }), // made before the count
  ];
  const c = computeLedger(entries).days[0].products.chicken;
  assert.deepEqual(c.changes[0].diff, { birds: 0, packets: 0, kg: 1 }); // paper 8 kg after the sale, counted 9
  assert.deepEqual([c.close.birds, c.close.kg], [4, 9]);
  const bad = (o) => checkEntry(normalizeEntry(row({ type: 'count', ...o }))).errors.map((e) => e.field);
  assert.deepEqual(bad({ product: 'chicken' }), ['kg']);           // nothing counted
  assert.deepEqual(bad({ product: 'masala', kg: 1 }), ['kg']);     // masala has no kg
  assert.deepEqual(bad({ product: 'meat', birds: 2, kg: 1 }), ['birds']);
});
