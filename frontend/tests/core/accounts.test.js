// The accountant's workbook: what each sheet holds for a range of days.
import { test, expect } from 'vitest';
import { accountBook, longDate } from '../../src/core/accounts.js';
import { computeLedger, mergeSettings } from '../../src/core/ledger.js';
import { makeT } from '../../src/ui/i18n.js';
import { toSheets } from '../../src/ui/excel.js';

const settings = mergeSettings({});
const t = makeT('en', settings.products);
const at = (date, hh) => new Date(`${date}T${hh}:00`).toISOString();
let n = 0;
const e = (date, hh, fields) => ({ id: `x${++n}`, date, createdAt: at(date, hh), order: Date.parse(at(date, hh)), ...fields });
const entries = [
  e('2026-12-01', '07:00', { type: 'opening', amount: 1000 }),
  e('2026-12-01', '07:01', { type: 'opening', product: 'chicken', birds: 10, kg: 20 }),
  e('2026-12-01', '09:00', { type: 'sale', product: 'chicken', birds: 1, kg: 2, amount: 320, mode: 'cash' }),
  e('2026-12-01', '09:30', { type: 'sale', product: 'chicken', birds: 1, kg: 2.5, amount: 400, mode: 'credit', customer: 'Customer A' }),
  e('2026-12-01', '10:00', { type: 'payout', amount: 150, label: 'tea' }),
  e('2026-12-02', '08:00', { type: 'delivery', product: 'chicken', birds: 5, kg: 10 }),
  e('2026-12-02', '09:00', { type: 'sale', product: 'chicken', birds: 2, kg: 4, amount: 640, mode: 'gpay' }),
  e('2026-12-02', '10:00', { type: 'credit_paid', amount: 500, mode: 'cash', customer: 'Customer A' }), // 100 more than owed
  e('2026-12-02', '11:00', { type: 'other_income', amount: 50, label: 'liver' }),
  e('2026-12-02', '12:00', { type: 'death', product: 'chicken', birds: 1, kg: 2 }),
  e('2026-12-02', '13:00', { type: 'count', product: 'chicken', birds: 10 }),
  e('2026-12-03', '09:00', { type: 'credit_old', amount: 700, customer: 'Customer B' }),
  e('2026-12-03', '09:10', { type: 'payout', amount: 999999999, label: 'refused: too big' }), // rejected: left out everywhere
];
const ledger = computeLedger(entries, settings);
const book = (from, to) => accountBook({ t, ledger, entries, from, to, shop: 'Test Stall' });
const sheet = (b, name) => b.sheets.find((s) => s.name === name);

test('one file, a sheet per book, named for the period', () => {
  const b = book('2026-12-01', '2026-12-02');
  expect(b.sheets.map((s) => s.name)).toEqual(['Summary', 'Day book', 'Sales', 'Expenses', 'Other income', 'Debtors', 'Credit lines', 'Stock']);
  expect(b.fileName).toBe('accounts_2026-12-01_to_2026-12-02.xlsx');
  expect(b.period).toBe('1 Dec 2026 to 2 Dec 2026');
  expect(book('2026-12-02', '2026-12-02').fileName).toBe('accounts_2026-12-02.xlsx');
  expect(longDate('2026-12-02')).toBe('2 Dec 2026');
});

test('daily summary: how the cash moved each day, with totals', () => {
  const s = sheet(book('2026-12-01', '2026-12-02'), 'Summary');
  expect(s.rows).toEqual([
    ['2026-12-01', 1000, 320, 0, 400, 720, 0, 0, 0, 150, 0, 1170, 400],
    ['2026-12-02', 1170, 0, 640, 0, 640, 50, 500, 0, 0, 0, 1720, 0],
  ]);
  expect(s.total).toEqual(['Total', null, 320, 640, 400, 1360, 50, 500, 0, 150, 0, null, null]);
});

test('day book: every entry in the range, in order, with its time; a refused entry is left out', () => {
  const s = sheet(book('2026-12-01', '2026-12-03'), 'Day book');
  expect(s.rows).toHaveLength(12);
  expect(s.rows[2]).toEqual(['2026-12-01', '9:00 am', 'Sale', 'Chicken', 1, null, 2, 320, 'Cash', null, null, null]);
  expect(s.rows.at(-1)).toEqual(['2026-12-03', '9:00 am', 'Old credit', null, null, null, null, 700, null, 'Customer B', null, null]);
});

test('sales register with the rate per kg; expenses and other income registers; totals', () => {
  const b = book('2026-12-01', '2026-12-02');
  expect(sheet(b, 'Sales').rows.map((r) => [r[2], r[4], r[6], r[7], r[8], r[9]])).toEqual([
    ['Chicken', 2, 160, 320, 'Cash', null], ['Chicken', 2.5, 160, 400, 'Credit', 'Customer A'], ['Chicken', 4, 160, 640, 'GPay', null],
  ]);
  expect(sheet(b, 'Sales').total).toEqual(['Total', null, null, 4, 8.5, 0, null, 1360, null, null]);
  expect(sheet(b, 'Expenses').rows).toEqual([['2026-12-01', '10:00 am', 'tea', 150, null]]);
  expect(sheet(b, 'Expenses').total).toEqual(['Total', null, null, 150, null]);
  expect(sheet(b, 'Other income').rows).toEqual([['2026-12-02', '11:00 am', 'liver', 50, null]]);
  expect(sheet(book('2026-12-03', '2026-12-03'), 'Expenses').total).toBeNull();
});

test('debtors: owed at start + credit sales + old credit − paid back = owed at end; extra paid is shown apart', () => {
  const s = sheet(book('2026-12-02', '2026-12-03'), 'Debtors');
  expect(s.rows).toEqual([
    ['Customer B', 0, 0, 700, 0, 700, null],
    ['Customer A', 400, 0, 0, 400, 0, 100],
  ]);
  expect(s.total).toEqual(['Total', 400, 0, 700, 400, 700, 100]);
  const lines = sheet(book('2026-12-01', '2026-12-03'), 'Credit lines');
  expect(lines.rows).toEqual([
    ['2026-12-01', '9:30 am', 'Customer A', 'Credit sale', 'Chicken', 400, null, null, 400],
    ['2026-12-02', '10:00 am', 'Customer A', 'Credit paid back', null, null, 500, 'Cash', 0],
    ['2026-12-03', '9:00 am', 'Customer B', 'Old credit', null, 700, null, null, 700],
  ]);
  // Before the range: still owed at the start, even with nothing in the range.
  expect(sheet(book('2026-12-04', '2026-12-04'), 'Debtors').rows).toEqual([['Customer B', 700, 0, 0, 0, 700, null]]);
});

test('stock register: opening + received − sold − died ± corrected = closing', () => {
  const s = sheet(book('2026-12-01', '2026-12-02'), 'Stock');
  expect(s.rows).toEqual([
    ['2026-12-01', 'Chicken', 10, 20, 0, 0, 2, 4.5, 0, 0, 0, 0, 8, 15.5, 720],
    ['2026-12-02', 'Chicken', 8, 15.5, 5, 10, 2, 4, 1, 2, 0, 0, 10, 19.5, 640], // the count found 10 birds: as on paper
  ]);
});

test('the sheets become rows for the Excel file: title, period, headers, numbers as numbers, a bold total', () => {
  const [summary] = toSheets(book('2026-12-01', '2026-12-02'));
  expect(summary.sheet).toBe('Summary');
  expect(summary.stickyRowsCount).toBe(3);
  expect(summary.data[0][0]).toMatchObject({ value: 'Test Stall: Daily summary', fontWeight: 'bold' });
  expect(summary.data[1][0].value).toBe('1 Dec 2026 to 2 Dec 2026');
  expect(summary.data[2][0]).toMatchObject({ value: 'Date', fontWeight: 'bold' });
  const day = summary.data[3];
  expect(day[0].value.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  expect(day[0].format).toBe('dd-mm-yyyy');
  expect(day[1]).toMatchObject({ value: 1000, type: Number, format: '#,##0.00' });
  const total = summary.data[5];
  expect(total[0]).toMatchObject({ value: 'Total', fontWeight: 'bold' });
  expect(total[1]).toMatchObject({ value: '', fontWeight: 'bold' });
  expect(summary.data.at(-1)[0].value).toMatch(/^Closing cash = /);
  const empty = toSheets(book('2026-12-05', '2026-12-05')).find((x) => x.sheet === 'Sales');
  expect(empty.data[3][0].value).toBe('Nothing in this period');
  const stock = toSheets(book('2026-12-01', '2026-12-01')).find((x) => x.sheet === 'Stock');
  expect(stock.data[3][3]).toMatchObject({ value: 20, format: '0.000' });
  expect(stock.data[3][2]).toMatchObject({ value: 10, format: '0' });
});
