// The day's message for the owner, in the language chosen on the phone.
import { PRODUCTS, SETTINGS } from './ledger.js';

const rs = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

// "3 birds, 6.2 kg", "4 packets" or "2 kg", in the chosen language. Shared with the app's day screen.
export function quantity(p, o, t) {
  if (PRODUCTS[p].unit === 'packet') return `${o.packets} ${t('packets')}`;
  return PRODUCTS[p].live ? `${o.birds} ${t('birds')}, ${o.kg} kg` : `${o.kg} kg`;
}

// The day's accounts for the owner, in the order of the notebook:
// each product (stock and sales), then how the cash in hand was worked out, then credit, then anything to check.
// *text* is bold on WhatsApp.
export function daySummary(day, t, { showRate = false, lang = 'en' } = {}) {
  const m = day.money;
  const date = new Date(`${day.date}T00:00:00`).toLocaleDateString(lang === 'ml' ? 'ml-IN' : 'en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const lines = [`*${SETTINGS.shopName}*`, `${t('summaryTitle')}: ${date}`, ''];

  // Products: start, received, sold, died, left. Every product is listed every day;
  // one with nothing sold or received that day is a single line with what is left.
  for (const [p, r] of Object.entries(day.products)) {
    const q = (o) => quantity(p, o, t);
    const moved = r.sold.count || r.died.birds || r.delivered.kg || r.delivered.packets || r.delivered.birds;
    if (!moved) {
      const left = r.stockKnown ? `*${q(r.close)}*` : t('notCounted');
      lines.push(`*${t(`product_${p}`)}* ${t('left')}: ${left}`, '');
      continue;
    }
    const perUnit = t(PRODUCTS[p].unit === 'packet' ? 'perPacket' : 'perKg').replace('₹', ''); // "/kg"
    lines.push(`*${t(`product_${p}`)}*${r.rate ? ` (${t('rateWord')} ₹${r.rate}${perUnit})` : ''}`);
    if (r.stockKnown) lines.push(`${t('start')}: ${q(day.open.stock[p])}`);
    if (r.delivered.kg || r.delivered.packets || r.delivered.birds) lines.push(`+ ${t('received')}: ${q(r.delivered)}`);
    if (r.sold.count) {
      const avg = showRate && r.sold.ratePerKg && PRODUCTS[p].unit === 'kg' ? ` (${t('avg')} ₹${r.sold.ratePerKg}/kg)` : '';
      lines.push(`− ${t('sold')}: ${q(r.sold)} = ${rs(r.sold.amount)}${avg}`);
    }
    if (r.died.birds) lines.push(`− ${t('died')}: ${r.died.birds} ${t('birds')}`);
    if (r.stockKnown) lines.push(`= ${t('left')}: *${q(r.close)}*${PRODUCTS[p].unit === 'kg' ? ` (${t('onPaper')})` : ''}`);
    // The birds ran out today: the kg left on paper is the real weight difference of the batch.
    if (r.drift !== null) lines.push(`${t('weightDiff')}: ${r.drift > 0 ? '+' : ''}${r.drift} kg`);
    lines.push('');
  }

  // Sales by how they were paid
  lines.push(`*${t('summarySales')}: ${rs(m.sales)}*`);
  const gpay = m.salesGpay + m.gpayTotal;
  lines.push(`${t('mode_cash')}: ${rs(m.sales - m.salesCredit - m.salesGpay - m.gpayTotal)} · ${t('gpay')}: ${rs(gpay)} · ${t('mode_credit')}: ${rs(m.salesCredit)}`);
  lines.push('');

  // How the cash in hand was worked out, line by line, so it can be checked against the drawer
  lines.push(`*${t('summaryCash')}*`);
  lines.push(`${t('openingCash')}: ${rs(day.open.cash)}`);
  lines.push(`+ ${t('cashSales')}: ${rs(m.salesCash - m.gpayTotal)}`);
  if (m.otherIncome) lines.push(`+ ${t('otherIncome')}: ${rs(m.otherIncome)}`);
  if (m.creditPaidCash) lines.push(`+ ${t('creditPaid')}: ${rs(m.creditPaidCash)}`);
  if (m.payoutsTotal) {
    // Each payout on its own line, with what it was for (old ledger pages have no reason: amount only)
    lines.push(`− ${t('paidOut')}: ${rs(m.payoutsTotal)}`);
    for (const x of m.payouts) lines.push(`    ${x.label ? `${x.label} ` : ''}${rs(x.amount)}`);
  }
  lines.push(`= *${t('cashInHand')}: ${rs(day.close.cash)}*`);
  lines.push('');

  // Credit
  lines.push(`*${t('summaryCredit')}*`);
  if (m.salesCredit || m.creditPaid) lines.push(`${t('creditGiven')}: ${rs(m.salesCredit)} · ${t('creditPaid')}: ${rs(m.creditPaid)}`);
  lines.push(`${t('creditOutstanding')}: ${rs(day.creditOutstanding)}`);

  // Anything that does not add up
  const checks = [...day.mismatches.map((x) => `${t('summaryWritten')} ${x.what} ${x.field}: ${x.written} → ${x.computed}`), ...day.flags];
  if (checks.length) {
    lines.push('', `*${t('checks')}*`);
    for (const c of checks) lines.push(`• ${c}`);
  }
  return lines.join('\n');
}
