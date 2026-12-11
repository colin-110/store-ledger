// Tests for src/core/csv.js.
import { test, expect } from 'vitest';
import { parseCsv, toCsv, COLUMNS } from '../../src/core/csv.js';

test('reads quoted fields, commas and doubled quotes', () => {
  const rows = parseCsv('date,type,label\n2026-01-01,payout,"tea, snacks"\n2026-01-01,payout,"the ""big"" one"\n');
  expect(rows.map((r) => r.label)).toEqual(['tea, snacks', 'the "big" one']);
});

test('Windows line endings, a byte-order mark, blank lines and # comments', () => {
  const rows = parseCsv('﻿Date,Type\r\n# a comment\r\n\r\n2026-01-01,sale\r\n');
  expect(rows).toEqual([{ line: 4, date: '2026-01-01', type: 'sale' }]);
});

test('keeps the line number of each row, even after a quoted line break', () => {
  const rows = parseCsv('date,note\n2026-01-01,"two\nlines"\n2026-01-02,x\n');
  expect(rows.map((r) => [r.line, r.date])).toEqual([[2, '2026-01-01'], [4, '2026-01-02']]);
});

test('missing cells are empty, an empty file gives no rows', () => {
  expect(parseCsv('date,type,amount\n2026-01-01,sale\n')[0].amount).toBe('');
  expect(parseCsv('')).toEqual([]);
});

test('toCsv writes every column and reads back the same', () => {
  const entries = [{ date: '2026-01-01', type: 'payout', amount: 700, label: 'a, "b"', note: 'line\nbreak' }];
  const text = toCsv(entries);
  expect(text.split('\n')[0]).toBe(COLUMNS.join(','));
  const [back] = parseCsv(text);
  expect(back).toMatchObject({ date: '2026-01-01', type: 'payout', amount: '700', label: 'a, "b"', note: 'line\nbreak', kg: '' });
});
