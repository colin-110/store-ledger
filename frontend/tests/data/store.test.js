// Tests for src/data/store.js: the parts shared by both adapters.
import { test, expect } from 'vitest';
import { withOrder, forSaving } from '../../src/data/store.js';

test('entries are ordered by when they were made', () => {
  expect(withOrder({ id: 'a', createdAt: '2026-01-01T10:00:00Z' }).order).toBe(Date.parse('2026-01-01T10:00:00Z'));
  expect(withOrder({ id: 'a' }).order).toBeNull(); // imported rows have no time: they keep their line order
});

test('what is saved has no id or order, keeps a CSV line number, and says where it came from', () => {
  expect(forSaving({ id: 'x', order: 5, line: 0, date: '2026-01-01', type: 'sale' }, 'app')).toEqual({ date: '2026-01-01', type: 'sale', source: 'app' });
  expect(forSaving({ line: 12, date: '2026-01-01', type: 'sale' }, 'csv')).toEqual({ date: '2026-01-01', type: 'sale', line: 12, source: 'csv' });
});
