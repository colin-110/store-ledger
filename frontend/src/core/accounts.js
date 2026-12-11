// The accountant's workbook: the ledger for a range of days, laid out as an accountant keeps books.
// Sheets: a daily summary, the day book (every entry), the sales and expenses registers,
// the debtors (who owes, from start to end of the range), each credit line, and the stock register.
// No React and no file format here: src/ui/excel.js turns these tables into an .xlsx file.
import { normalizeEntry } from './ledger.js';
import { entryTime } from './credit.js';

// Column kinds: date, time, text, money (₹, 2 decimals), kg (3 decimals), count (whole number).
const col = (header, kind, width) => ({ header, kind, width });
const sum = (rows, i) => Math.round(rows.reduce((a, r) => a + (typeof r[i] === 'number' ? r[i] : 0), 0) * 1000) / 1000;
const inRange = (date, from, to) => date >= from && date <= to;
// The total row: the columns listed are added up; the first cell says "Total".
const totals = (rows, columns, which) => columns.map((_, i) => (i === 0 ? 'Total' : which.includes(i) ? sum(rows, i) : null));

// "1 Dec 2026", for titles.
export const longDate = (date) => new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

// t: the English labels (makeT('en', products)): accountants get the books in English.
export function accountBook({ t, ledger, entries, from, to, shop }) {
  const days = ledger.days.filter((d) => inRange(d.date, from, to));
  const rejected = new Set(ledger.rejected.map((r) => r.entry.id).filter(Boolean));
  const product = (p) => (p ? t(`product_${p}`) : null);
  const mode = (m) => (m ? t(`mode_${m}`) : null);
  // Every entry in the range, in the order it was made (imported pages: in line order).
  const list = entries
    .map((raw) => ({ raw, e: normalizeEntry(raw) }))
    .filter(({ raw, e }) => e.date && inRange(e.date, from, to) && !rejected.has(raw.id))
    .sort((a, b) => a.e.date.localeCompare(b.e.date) || (a.raw.order ?? 0) - (b.raw.order ?? 0) || (a.raw.line ?? 0) - (b.raw.line ?? 0));
  const of = (type) => list.filter(({ e }) => e.type === type);

  const sheets = [];

  // 1. Daily summary: one line per day, how the cash moved.
  {
    const columns = [
      col('Date', 'date', 12), col('Opening cash', 'money', 13), col('Cash sales', 'money', 12), col('GPay sales', 'money', 12),
      col('Credit sales', 'money', 12), col('Total sales', 'money', 12), col('Other income', 'money', 12),
      col('Credit received (cash)', 'money', 14), col('Credit received (GPay)', 'money', 14), col('Expenses', 'money', 12),
      col('GPay total (old pages)', 'money', 14), col('Closing cash', 'money', 13), col('Total credit owed', 'money', 14),
    ];
    const rows = days.map((d) => {
      const m = d.money;
      return [d.date, d.open.cash, m.salesCash, m.salesGpay, m.salesCredit, m.sales, m.otherIncome,
        m.creditPaidCash, Math.round((m.creditPaid - m.creditPaidCash) * 100) / 100, m.payoutsTotal, m.gpayTotal, d.close.cash, d.creditOutstanding];
    });
    sheets.push({ name: 'Summary', title: 'Daily summary', columns, rows, total: rows.length ? totals(rows, columns, [2, 3, 4, 5, 6, 7, 8, 9, 10]) : null,
      note: 'Closing cash = opening cash + cash sales + other income + credit received in cash − expenses − GPay total (old pages).' });
  }

  // 2. Day book: every entry.
  {
    const columns = [
      col('Date', 'date', 12), col('Time', 'time', 9), col('Entry', 'text', 16), col('Product', 'text', 10), col('Birds', 'count', 7),
      col('Packets / pieces', 'count', 9), col('Kg', 'kg', 9), col('Amount', 'money', 12), col('Payment', 'text', 9),
      col('Customer', 'text', 18), col('What for', 'text', 16), col('Note', 'text', 20),
    ];
    const rows = list.map(({ raw, e }) => [e.date, entryTime(raw), t(`type_${e.type}`), product(e.product), e.birds, e.packets, e.kg,
      e.amount, mode(e.mode), e.customer, e.label, e.note]);
    sheets.push({ name: 'Day book', title: 'Day book (every entry)', columns, rows, total: null });
  }

  // 3. Sales register.
  {
    const columns = [
      col('Date', 'date', 12), col('Time', 'time', 9), col('Product', 'text', 10), col('Birds', 'count', 7), col('Kg', 'kg', 9),
      col('Packets / pieces', 'count', 9), col('Rate', 'money', 10), col('Amount', 'money', 12), col('Payment', 'text', 9), col('Customer', 'text', 18),
    ];
    const rows = of('sale').map(({ raw, e }) => {
      const qty = e.packets || e.kg;
      return [e.date, entryTime(raw), product(e.product), e.birds, e.kg, e.packets, qty ? Math.round((e.amount / qty) * 100) / 100 : null,
        e.amount, mode(e.mode), e.customer];
    });
    sheets.push({ name: 'Sales', title: 'Sales register', columns, rows, total: rows.length ? totals(rows, columns, [3, 4, 5, 7]) : null,
      note: 'Rate = amount ÷ kg (or ÷ packets/pieces).' });
  }

  // 4. Expenses register (money paid out of the drawer), then other income.
  {
    const columns = [col('Date', 'date', 12), col('Time', 'time', 9), col('Paid for', 'text', 22), col('Amount', 'money', 12), col('Note', 'text', 24)];
    const rows = of('payout').map(({ raw, e }) => [e.date, entryTime(raw), e.label, e.amount, e.note]);
    sheets.push({ name: 'Expenses', title: 'Expenses register', columns, rows, total: rows.length ? totals(rows, columns, [3]) : null });
    const income = of('other_income').map(({ raw, e }) => [e.date, entryTime(raw), e.label, e.amount, e.note]);
    const incomeColumns = [col('Date', 'date', 12), col('Time', 'time', 9), col('Received for', 'text', 22), col('Amount', 'money', 12), col('Note', 'text', 24)];
    sheets.push({ name: 'Other income', title: 'Other income register', columns: incomeColumns, rows: income, total: income.length ? totals(income, incomeColumns, [3]) : null });
  }

  // 5. Debtors: for each customer, owed at the start of the range, what was added and paid, owed at the end.
  // A payment bigger than what was owed settles credit from before the records began (see computeLedger).
  {
    const byId = new Map(entries.map((e) => [e.id, e]));
    const debtors = [];
    const lines = [];
    for (const [customer, history] of Object.entries(ledger.creditHistory)) {
      let before = 0;
      const row = { start: 0, given: 0, old: 0, paid: 0, older: 0, end: 0, any: false };
      for (const h of history) {
        if (h.date < from) row.start = Math.max(h.balance, 0);
        if (inRange(h.date, from, to)) {
          row.any = true;
          const applied = h.type === 'credit_paid' ? before - h.balance : 0;
          if (h.type === 'sale') row.given += h.amount;
          if (h.type === 'credit_old') row.old += h.amount;
          if (h.type === 'credit_paid') {
            row.paid += applied;
            row.older += h.amount - applied;
          }
          lines.push([h.date, entryTime(byId.get(h.id)), customer, h.type === 'sale' ? 'Credit sale' : t(`type_${h.type}`), product(h.product),
            h.type === 'credit_paid' ? null : h.amount, h.type === 'credit_paid' ? h.amount : null, h.type === 'credit_paid' ? mode(h.mode) : null, Math.max(h.balance, 0)]);
        }
        if (h.date <= to) row.end = Math.max(h.balance, 0);
        before = h.balance;
      }
      if (row.any || row.start > 0) debtors.push([customer, row.start, row.given, row.old, row.paid, row.end, row.older || null]);
    }
    debtors.sort((a, b) => b[5] - a[5] || a[0].localeCompare(b[0]));
    lines.sort((a, b) => a[0].localeCompare(b[0]));
    const columns = [
      col('Customer', 'text', 20), col('Owed at start', 'money', 13), col('Credit sales', 'money', 12), col('Old credit added', 'money', 13),
      col('Paid back', 'money', 12), col('Owed at end', 'money', 13), col('Paid for credit from before the records', 'money', 18),
    ];
    sheets.push({ name: 'Debtors', title: 'Debtors (who owes the shop)', columns, rows: debtors, total: debtors.length ? totals(debtors, columns, [1, 2, 3, 4, 5, 6]) : null,
      note: 'Owed at end = owed at start + credit sales + old credit added − paid back.' });
    const lineColumns = [
      col('Date', 'date', 12), col('Time', 'time', 9), col('Customer', 'text', 20), col('Entry', 'text', 16), col('Product', 'text', 10),
      col('Credit given', 'money', 12), col('Received', 'money', 12), col('Payment', 'text', 9), col('Owed after', 'money', 12),
    ];
    sheets.push({ name: 'Credit lines', title: 'Credit lines (each customer, line by line)', columns: lineColumns, rows: lines,
      total: lines.length ? totals(lines, lineColumns, [5, 6]) : null });
  }

  // 6. Stock register: per day and product, opening + received − sold − died ± corrected = closing.
  {
    const columns = [
      col('Date', 'date', 12), col('Product', 'text', 10),
      col('Opening (no.)', 'count', 9), col('Opening (kg)', 'kg', 10), col('Received (no.)', 'count', 9), col('Received (kg)', 'kg', 10),
      col('Sold (no.)', 'count', 9), col('Sold (kg)', 'kg', 10), col('Died (no.)', 'count', 9), col('Died (kg)', 'kg', 10),
      col('Corrected (no.)', 'count', 10), col('Corrected (kg)', 'kg', 10), col('Closing (no.)', 'count', 9), col('Closing (kg)', 'kg', 10),
      col('Sales amount', 'money', 12),
    ];
    const rows = [];
    for (const d of days) {
      for (const [p, r] of Object.entries(d.products)) {
        if (!r.active) continue;
        const kgOnly = t.products[p]?.unit === 'kg' && !t.products[p]?.live; // chicken is sold by kg but also counted in birds
        const byPacket = t.products[p]?.unit === 'packet';
        const no = (o, field = byPacket ? 'packets' : 'birds') => (kgOnly ? null : o[field] ?? 0);
        const kg = (o) => (byPacket ? null : o.kg ?? 0);
        const fix = r.changes.reduce((a, c) => ({ n: a.n + (byPacket ? c.diff.packets : c.diff.birds), kg: a.kg + c.diff.kg }), { n: 0, kg: 0 });
        const open = d.open.stock[p] ?? { birds: 0, packets: 0, kg: 0 };
        rows.push([d.date, product(p),
          r.stockKnown ? no(open) : null, r.stockKnown ? kg(open) : null, no(r.delivered), kg(r.delivered), no(r.sold), kg(r.sold),
          kgOnly || byPacket ? null : r.died.birds, kgOnly || byPacket ? null : r.died.kg, kgOnly ? null : fix.n, byPacket ? null : Math.round(fix.kg * 1000) / 1000,
          r.stockKnown ? no(r.close) : null, r.stockKnown ? kg(r.close) : null, r.sold.amount]);
      }
    }
    sheets.push({ name: 'Stock', title: 'Stock register', columns, rows, total: null,
      note: 'no. = birds for chicken, packets or pieces for the others. Kg left is on paper: weights drift a little as birds are sold.' });
  }

  const period = from === to ? longDate(from) : `${longDate(from)} to ${longDate(to)}`;
  return { shop, period, fileName: `accounts_${from === to ? from : `${from}_to_${to}`}.xlsx`, sheets };
}
