// The shop settings Alex can change: saved values are used only when they are valid.
import { test, expect } from 'vitest';
import { mergeSettings, SETTINGS, EDITABLE_SETTINGS } from '../../src/core/ledger.js';
import { daySummary } from '../../src/core/message.js';
import { computeLedger } from '../../src/core/ledger.js';
import { makeT } from '../../src/ui/i18n.js';

test('nothing saved: the defaults', () => {
  expect(mergeSettings(undefined)).toEqual(SETTINGS);
  expect(mergeSettings({})).toEqual(SETTINGS);
});

test('valid saved values replace the defaults', () => {
  const s = mergeSettings({ shopName: 'New name', showRateToOwner: false, maxBirdsPerSale: 5, maxKgPerSale: 7.5, rateWarnLow: 0.5, rateWarnHigh: 2 });
  expect(s).toMatchObject({ shopName: 'New name', showRateToOwner: false, maxBirdsPerSale: 5, maxKgPerSale: 7.5, rateWarnLow: 0.5, rateWarnHigh: 2 });
  expect(s.amountRoundTo).toBe(SETTINGS.amountRoundTo); // not editable, untouched
});

test('invalid or unknown saved values are ignored', () => {
  const s = mergeSettings({ shopName: '  ', showRateToOwner: 'no', maxBirdsPerSale: 2.5, maxKgPerSale: -1, rateWarnLow: 1.5, rateWarnHigh: 0.5, amountRoundTo: 1 });
  expect(s).toEqual(SETTINGS);
});

test('each editable setting has a check', () => {
  for (const k of Object.keys(EDITABLE_SETTINGS)) {
    expect(k in SETTINGS).toBe(true);
    expect(EDITABLE_SETTINGS[k](SETTINGS[k]), `default ${k} passes its own check`).toBe(true);
  }
});

test('the WhatsApp message uses the saved shop name and lists old credit', () => {
  const day = computeLedger([
    { date: '2026-01-01', type: 'opening', amount: 0 },
    { date: '2026-01-01', type: 'credit_old', amount: 600, customer: 'A' },
  ]).days[0];
  const text = daySummary(day, makeT('en'), { shopName: 'Test Stall' });
  expect(text.split('\n')[0]).toBe('*Test Stall*');
  expect(text).toContain('Old credit added: ₹600');
  expect(text).toContain('Total owed to shop: ₹600');
});
