#!/usr/bin/env node
// Prints the ledger for every day in data.csv, recomputed, and compares it with the totals written by hand.
// Usage: node scripts/report.js [path/to/data.csv]
import { readFileSync } from 'node:fs';
import { parseCsv } from '../src/core/csv.js';
import { computeLedger, PRODUCTS } from '../src/core/ledger.js';

const file = process.argv[2] ?? '../data.csv';
const rows = parseCsv(readFileSync(file, 'utf8'));
if (!rows.length) {
  console.log(`${file} has no entries yet.`);
  process.exit(0);
}

const { days, rejected, creditBalances, creditFromBefore } = computeLedger(rows);
const rs = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
const pad = (s, n) => String(s).padEnd(n);
const padL = (s, n) => String(s).padStart(n);

console.log(`${rows.length} rows read from ${file}: ${rows.length - rejected.length} used, ${rejected.length} rejected\n`);

// b = birds, pk = packets. kg left is a paper figure: birds are not re-weighed.
const amountOf = (p, o) => (PRODUCTS[p].unit === 'packet' ? `${o.packets} pk` : PRODUCTS[p].live ? `${o.birds} b, ${o.kg} kg` : `${o.kg} kg`);
const header = `${pad('date', 11)}${pad('product', 9)}${padL('sold', 18)}${padL('₹', 9)}${padL('₹/kg', 7)}${padL('left (kg on paper)', 22)}${padL('cash in hand', 14)}`;
console.log(header);
console.log('-'.repeat(header.length));
for (const d of days) {
  let first = true;
  for (const [p, r] of Object.entries(d.products)) {
    if (!r.active) continue;
    const left = r.stockKnown ? amountOf(p, r.close) : 'not counted';
    console.log(
      `${pad(first ? d.date : '', 11)}${pad(p, 9)}${padL(amountOf(p, r.sold), 18)}${padL(r.sold.amount, 9)}${padL(r.sold.ratePerKg ?? '-', 7)}${padL(left, 22)}${padL(first ? rs(d.close.cash) : '', 14)}`
    );
    first = false;
  }
  if (first) console.log(`${pad(d.date, 11)}${pad('-', 9)}${padL('', 56)}${padL(rs(d.close.cash), 14)}`);
}

const mismatches = days.flatMap((d) => d.mismatches.map((m) => ({ date: d.date, ...m })));
console.log(`\nHandwritten totals checked: ${days.reduce((n, d) => n + d.mismatches.length, 0) === 0 ? 'all match' : `${mismatches.length} mismatch(es)`}`);
for (const m of mismatches)
  console.log(`  ${m.date} line ${m.line}: ${m.what}${m.product ? ` (${m.product})` : ''} ${m.field} written ${m.written}, recomputed ${m.computed} (difference ${+(m.computed - m.written).toFixed(3)})`);

const flagged = days.filter((d) => d.flags.length || d.warnings.length);
if (flagged.length) {
  console.log('\nThings to look at:');
  for (const d of flagged) {
    for (const f of d.flags) console.log(`  ${d.date}: ${f}`);
    for (const w of d.warnings) console.log(`  ${d.date} line ${w.line}: ${w.message}`);
  }
}

if (rejected.length) {
  console.log('\nRejected rows (left out of every total):');
  for (const r of rejected) console.log(`  line ${r.entry.line}: ${r.errors.map((e) => e.message).join('; ')}`);
}

if (creditBalances.length) {
  console.log('\nStill owed to the shop:');
  for (const c of creditBalances) console.log(`  ${pad(c.customer, 16)}${padL(rs(c.balance), 10)}`);
}

if (creditFromBefore.length) {
  console.log('\nPaid back for credit from before these records:');
  for (const c of creditFromBefore) console.log(`  ${pad(c.customer, 16)}${padL(rs(c.amount), 10)}`);
}
