// Tests for src/core/message.js: the day's WhatsApp message.
import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseCsv } from '../../src/core/csv.js';
import { computeLedger } from '../../src/core/ledger.js';
import { daySummary } from '../../src/core/message.js';
import { makeT } from '../../src/ui/i18n.js';

const en = makeT('en');
const pages = computeLedger(parseCsv(readFileSync(new URL('../../../data.csv', import.meta.url), 'utf8')));

test('1 Dec message, whole', () => {
  expect(daySummary(pages.days[0], en)).toBe(`*St. Joseph's Chicken Stall*
Accounts: Tue, 1 Dec, 2026

*Chicken* (rate ₹160/kg)
Start: 47 Birds, 81.4 kg
− Sold: 23 Birds, 50.25 kg = ₹7,930
= Left: *24 Birds, 31.15 kg* (on paper)

*Meat* (rate ₹460/kg)
Start: 3 kg
− Sold: 2 kg = ₹920
= Left: *1 kg* (on paper)

*Ellu* Left: *4 kg*

*Masala* Left: *54 Packets*

*Sales: ₹8,850*
Cash: ₹3,350 · GPay: ₹5,500 · Credit: ₹0

*Cash*
Opening cash: ₹9,490
+ Cash sales: ₹3,350
− Paid out: ₹3,750
    collection ₹1,000
    collection ₹1,000
    Gokulam ₹700
    waste ₹150
    wage ₹900
= *Cash in hand: ₹9,090*

*Credit*
Total owed to shop: ₹0`);
});

test('2 Dec: delivery line and credit paid back in the cash section', () => {
  const text = daySummary(pages.days[1], en);
  expect(text).toContain('+ Received: 36 Birds, 82 kg');
  expect(text).toContain('+ Credit paid back: ₹380');
  expect(text).toContain('= *Cash in hand: ₹9,210*');
});

test('Malayalam message uses Malayalam labels', () => {
  const text = daySummary(pages.days[1], makeT('ml'), { lang: 'ml' });
  expect(text).toContain('*കോഴി*');
  expect(text).toContain('ബാക്കി: *44 എണ്ണം, 78.15 kg*');
  expect(text).not.toContain('Left:');
});

const run = (entries) => computeLedger(entries.map((e) => ({ date: '2026-01-01', ...e }))).days[0];

test('weight difference line when the last bird is sold', () => {
  const text = daySummary(run([
    { type: 'opening', amount: 0 },
    { type: 'opening', product: 'chicken', birds: 2, kg: 4 },
    { type: 'sale', product: 'chicken', birds: 2, kg: 4.4, amount: 700 },
  ]), en);
  expect(text).toContain(`${en('weightDiff')}: -0.4 kg`);
});

test('a payout without a reason shows the amount only; stock never counted says so', () => {
  const text = daySummary(run([
    { type: 'opening', amount: 500 },
    { type: 'payout', amount: 100 },
  ]), en);
  expect(text).toContain('− Paid out: ₹100\n    ₹100');
  expect(text).toContain(`*Chicken* Left: ${en('notCounted')}`);
});

test('anything that does not add up is listed under the checks heading', () => {
  const text = daySummary(run([
    { type: 'opening', amount: 1000 },
    { type: 'written_total', label: 'cash', amount: 999 },
  ]), en);
  expect(text).toContain(`*${en('checks')}*`);
  expect(text).toContain('999 → 1000');
});
