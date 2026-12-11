// Property tests: thousands of random days thrown at the ledger. Instead of one expected number,
// each test states something that must hold for any day at all (stock and cash balance, nothing crashes).
// When one fails, fast-check prints the smallest set of entries that breaks it.
import { test, expect } from 'vitest';
import fc from 'fast-check';
import { computeLedger, suggestAmount, PRODUCTS, SETTINGS } from '../../src/core/ledger.js';
import { joinKg } from '../../src/core/format.js';
import { parseCsv, toCsv, COLUMNS } from '../../src/core/csv.js';

const RUNS = { numRuns: 1000 };
const near = (a, b, tol = 0.0011) => Math.abs(a - b) <= tol;

// ---- random but valid entries ----
const date = fc.integer({ min: 1, max: 5 }).map((d) => `2026-12-0${d}`);
const kg = fc.integer({ min: 1, max: 9999 }).map((g) => g / 1000);    // 0.001 to 9.999 kg, in grams
const rupee = fc.integer({ min: 1, max: 5000 });
const paise = fc.integer({ min: 1, max: 500000 }).map((p) => p / 100); // amounts with paise
const customer = fc.constantFrom('A', 'B', 'C');

const sale = fc.oneof(
  fc.record({ date, type: fc.constant('sale'), product: fc.constant('chicken'), birds: fc.integer({ min: 1, max: 3 }), kg, amount: rupee, mode: fc.constantFrom('cash', 'gpay') }),
  fc.record({ date, type: fc.constant('sale'), product: fc.constantFrom('meat', 'ellu'), kg, amount: rupee, mode: fc.constantFrom('cash', 'gpay') }),
  fc.record({ date, type: fc.constant('sale'), product: fc.constant('masala'), packets: fc.integer({ min: 1, max: 5 }), amount: rupee }),
  fc.record({ date, type: fc.constant('sale'), product: fc.constant('chicken'), birds: fc.integer({ min: 1, max: 3 }), kg, amount: rupee, mode: fc.constant('credit'), customer }),
);
const delivery = fc.oneof(
  fc.record({ date, type: fc.constant('delivery'), product: fc.constant('chicken'), birds: fc.integer({ min: 1, max: 60 }), kg: fc.integer({ min: 1, max: 150 }) }),
  fc.record({ date, type: fc.constant('delivery'), product: fc.constantFrom('meat', 'ellu'), kg: fc.integer({ min: 1, max: 10 }) }),
  fc.record({ date, type: fc.constant('delivery'), product: fc.constant('masala'), packets: fc.integer({ min: 1, max: 50 }) }),
);
const money = fc.oneof(
  fc.record({ date, type: fc.constant('payout'), amount: paise, label: fc.constantFrom('wage', 'tea', 'Gokulam') }),
  fc.record({ date, type: fc.constant('other_income'), amount: paise, label: fc.constant('liver') }),
  fc.record({ date, type: fc.constant('credit_paid'), amount: rupee, mode: fc.constantFrom('cash', 'gpay'), customer }),
  fc.record({ date, type: fc.constant('gpay_total'), amount: rupee }),
  fc.record({ date, type: fc.constant('death'), product: fc.constant('chicken'), birds: fc.constant(1), kg }),
);
const start = [{ date: '2026-12-01', type: 'opening', amount: 5000 }, { date: '2026-12-01', type: 'opening', product: 'chicken', birds: 40, kg: 80 }];
const days = fc.array(fc.oneof(sale, delivery, money), { maxLength: 60 }).map((list) => [...start, ...list]);

test('every valid entry is accepted', () => {
  fc.assert(fc.property(days, (entries) => {
    expect(computeLedger(entries).rejected).toEqual([]);
  }), RUNS);
});

test('cash in hand = opening + cash sales + other income + credit paid in cash − paid out − GPay totals, every day', () => {
  fc.assert(fc.property(days, (entries) => {
    for (const d of computeLedger(entries).days) {
      const m = d.money;
      const expected = d.open.cash + m.salesCash + m.otherIncome + m.creditPaidCash - m.payoutsTotal - m.gpayTotal;
      expect(near(d.close.cash, expected, 0.006)).toBe(true);
      expect(near(m.sales, m.salesCash + m.salesGpay + m.salesCredit, 0.006)).toBe(true);
    }
  }), RUNS);
});

test('each day starts with what the day before ended with', () => {
  fc.assert(fc.property(days, (entries) => {
    const list = computeLedger(entries).days;
    for (let i = 1; i < list.length; i++) {
      expect(list[i].open.cash).toBe(list[i - 1].close.cash);
      expect(list[i].open.stock).toEqual(list[i - 1].close.stock);
    }
  }), RUNS);
});

test('stock left = start + received − sold − died, for every product, every day', () => {
  fc.assert(fc.property(days, (entries) => {
    for (const d of computeLedger(entries).days) {
      for (const p of Object.keys(PRODUCTS)) {
        const r = d.products[p];
        const s = d.open.stock[p];
        expect(r.close.birds).toBe(s.birds + r.delivered.birds - r.sold.birds - r.died.birds);
        expect(r.close.packets).toBe(s.packets + r.delivered.packets - r.sold.packets);
        expect(near(r.close.kg, s.kg + r.delivered.kg - r.sold.kg - r.died.kg)).toBe(true);
      }
    }
  }), RUNS);
});

test('credit owed is never below 0 and matches the per-customer balances at the end', () => {
  fc.assert(fc.property(days, (entries) => {
    const ledger = computeLedger(entries);
    for (const d of ledger.days) expect(d.creditOutstanding).toBeGreaterThanOrEqual(0);
    const last = ledger.days.at(-1);
    const total = ledger.creditBalances.reduce((a, c) => a + c.balance, 0);
    expect(near(last.creditOutstanding, total, 0.006)).toBe(true);
  }), RUNS);
});

test('the order entries arrive in does not change the totals (without stock corrections)', () => {
  fc.assert(fc.property(days, fc.integer(), (entries, seed) => {
    const shuffled = [...entries].sort((a, b) => ((JSON.stringify(a).length * 31 + seed) % 7) - ((JSON.stringify(b).length * 31 + seed) % 7));
    const a = computeLedger(entries).days.map((d) => [d.close.cash, d.close.stock, d.creditOutstanding]);
    const b = computeLedger(shuffled).days.map((d) => [d.close.cash, d.close.stock, d.creditOutstanding]);
    expect(b).toEqual(a);
  }), { numRuns: 300 });
});

test('a stock correction sets exactly what was counted, whatever came before', () => {
  const count = fc.record({ birds: fc.integer({ min: 0, max: 100 }), kg: fc.integer({ min: 0, max: 200000 }).map((g) => g / 1000) });
  fc.assert(fc.property(fc.array(sale, { maxLength: 20 }), count, (sales, c) => {
    const entries = [...start, ...sales].map((e, i) => ({ ...e, date: '2026-12-01', line: i + 1 }));
    entries.push({ date: '2026-12-01', type: 'count', product: 'chicken', ...c, line: entries.length + 1 });
    const r = computeLedger(entries).days[0].products.chicken;
    expect(r.close.birds).toBe(c.birds);
    expect(r.close.kg).toBe(c.kg);
    expect(r.changes).toHaveLength(1);
  }), RUNS);
});

// ---- anything at all, including nonsense: never crashes, and nonsense never reaches a total ----
const junk = fc.oneof(fc.string(), fc.integer(), fc.double(), fc.constant(null), fc.constant(''), fc.constant('NaN'), fc.constant('-5'), fc.constant(1.797693134862316e+306), fc.constant(1e308));
const anyEntry = fc.record({
  date: fc.oneof(date, junk), type: fc.oneof(fc.constantFrom('sale', 'payout', 'opening', 'count', 'credit_paid', 'rate'), junk),
  product: fc.oneof(fc.constantFrom('chicken', 'meat', 'ellu', 'masala'), junk), birds: junk, packets: junk, kg: junk, amount: junk,
  mode: fc.oneof(fc.constantFrom('cash', 'gpay', 'credit'), junk), customer: junk, label: junk,
}, { requiredKeys: [] });

test('any input at all: no crash, and every total is a real number', () => {
  fc.assert(fc.property(fc.array(anyEntry, { maxLength: 40 }), (entries) => {
    const ledger = computeLedger(entries);
    for (const d of ledger.days) {
      expect(Number.isFinite(d.close.cash)).toBe(true);
      for (const p of Object.keys(PRODUCTS)) for (const v of Object.values(d.products[p].close)) expect(Number.isFinite(v)).toBe(true);
    }
  }), RUNS);
});

// ---- small helpers ----
test('kg + grams always gives the exact weight in grams', () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: 999 }), fc.integer({ min: 0, max: 999 }), (w, g) => {
    expect(Math.round(Number(joinKg(String(w), String(g)).kg) * 1000)).toBe(w * 1000 + g);
  }), RUNS);
});

test('suggested amount is the exact price rounded down to ₹10', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 20000 }), fc.integer({ min: 1, max: 1000 }), (grams, rate) => {
    const exactPaise = grams * rate / 10;                      // whole paise: grams × ₹/kg ÷ 1000 × 100
    const step = SETTINGS.amountRoundTo * 100;
    expect(suggestAmount(grams / 1000, rate)).toBe((Math.floor(exactPaise / step) * step) / 100);
  }), { numRuns: 5000, examples: [[1150, 200], [2300, 170], [350, 200], [2850, 160]] }); // 1.15 kg × ₹200 = ₹230 exactly
});

test('CSV: anything written out reads back the same', () => {
  const text = fc.string({ unit: fc.constantFrom('a', 'Z', '1', ' ', ',', '"', '\n', '\r', '₹', 'ക', '#') });
  const entry = fc.record(Object.fromEntries(COLUMNS.map((c) => [c, c === 'date' ? date : text])));
  fc.assert(fc.property(fc.array(entry, { minLength: 1, maxLength: 10 }), (entries) => {
    const back = parseCsv(toCsv(entries)).map(({ line: _line, ...rest }) => rest);
    expect(back).toEqual(entries);
  }), RUNS);
});
