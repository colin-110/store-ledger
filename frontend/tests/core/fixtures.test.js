// Runs fixtures/ledger-cases.json (at the top of the repo, shared with any backend) against src/core/ledger.js.
// The same JSON file is meant for any other implementation of the ledger (for example a Python backend),
// so both are held to the same expected numbers.
import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { computeLedger, mergeSettings } from '../../src/core/ledger.js';

const { cases } = JSON.parse(readFileSync(new URL('../../../fixtures/ledger-cases.json', import.meta.url), 'utf8'));

function entriesOf(c) {
  const extra = c.repeat ? Array.from({ length: c.repeat.times }, () => ({ ...c.repeat.entry })) : [];
  return [...c.entries, ...extra];
}

describe('ledger fixtures', () => {
  test.each(cases.map((c) => [c.name, c]))('%s', (_, c) => {
    const result = computeLedger(entriesOf(c), mergeSettings(c.settings));
    const want = c.expect;

    if ('rejected' in want) expect(result.rejected).toHaveLength(want.rejected);
    if ('creditBalances' in want) expect(result.creditBalances).toEqual(want.creditBalances);
    if ('creditFromBefore' in want) expect(result.creditFromBefore).toEqual(want.creditFromBefore);

    for (const w of want.days ?? []) {
      const day = result.days.find((d) => d.date === w.date);
      expect(day, `day ${w.date}`).toBeDefined();
      if ('openCash' in w) expect(day.open.cash).toBe(w.openCash);
      if ('closeCash' in w) expect(day.close.cash).toBe(w.closeCash);
      if ('sales' in w) expect(day.money.sales).toBe(w.sales);
      if ('creditOutstanding' in w) expect(day.creditOutstanding).toBe(w.creditOutstanding);
      for (const [p, s] of Object.entries(w.stock ?? {})) expect(day.products[p].close).toMatchObject(s);
      for (const [p, d] of Object.entries(w.drift ?? {})) expect(day.products[p].drift).toBe(d);
      for (const [p, k] of Object.entries(w.stockKnown ?? {})) expect(day.products[p].stockKnown).toBe(k);
      for (const [p, list] of Object.entries(w.changes ?? {})) expect(day.products[p].changes.map((x) => x.diff)).toEqual(list);
      for (const text of w.flags ?? []) expect(day.flags.some((f) => f.includes(text)), `flag "${text}" in ${JSON.stringify(day.flags)}`).toBe(true);
      if ('mismatches' in w) expect(day.mismatches).toMatchObject(w.mismatches);
      if ('warnings' in w) {
        const asked = day.warnings.filter((x) => x.confirm).map((x) => x.message);
        expect(asked).toHaveLength(w.warnings.length);
        for (const text of w.warnings) expect(asked.some((m) => m.includes(text)), `"${text}" in ${JSON.stringify(asked)}`).toBe(true);
      }
    }
  });
});
