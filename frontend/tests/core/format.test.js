// Tests for src/core/format.js.
import { test, expect } from 'vitest';
import { rupees, todayIso, quantity, changeText, joinKg } from '../../src/core/format.js';
import { makeT } from '../../src/ui/i18n.js';

const t = makeT('en');

test('rupees use Indian grouping', () => {
  expect(rupees(123456)).toBe('₹1,23,456');
  expect(rupees(null)).toBe('₹0');
});

test('today is the local date, not UTC', () => {
  expect(todayIso(new Date(2026, 11, 1, 23, 30))).toBe('2026-12-01');
});

test('quantity is written in each product\'s own unit', () => {
  expect(quantity('chicken', { birds: 3, kg: 6.2 }, t)).toBe('3 Birds, 6.2 kg');
  expect(quantity('meat', { kg: 2 }, t)).toBe('2 kg');
  expect(quantity('masala', { packets: 4 }, t)).toBe('4 Packets');
});

test('stock changes have a sign, and only the product\'s own fields', () => {
  expect(changeText('chicken', { birds: 1, packets: 0, kg: -0.65 }, t)).toBe('+1 Birds, −0.65 kg');
  expect(changeText('masala', { birds: 0, packets: -2, kg: 0 }, t)).toBe('−2 Packets');
  expect(changeText('meat', { birds: 0, packets: 0, kg: 0 }, t)).toBe(t('noChange'));
});

test('kg and grams join into one weight', () => {
  expect(joinKg('2', '850')).toEqual({ kg: '2.85' });
  expect(joinKg('', '250')).toEqual({ kg: '0.25' });
  expect(joinKg('3', '')).toEqual({ kg: '3' });
  expect(joinKg('2', '5')).toEqual({ kg: '2.005' });  // grams are grams: 5 g, not 500 g
  expect(joinKg(' ', '')).toEqual({ kg: '' });
  expect(joinKg('2.5', '')).toMatchObject({ bad: true });
  expect(joinKg('2', '1000')).toMatchObject({ bad: true });
  expect(joinKg('x', '')).toMatchObject({ bad: true });
});
