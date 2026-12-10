// The day's message for the owner, in the language chosen on the phone.
import { PRODUCTS, SETTINGS } from './ledger.js';

const rs = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

// "3 birds, 6.2 kg", "4 packets" or "2 kg", in the chosen language. Shared with the app's day screen.
export function quantity(p, o, t) {
  if (PRODUCTS[p].unit === 'packet') return `${o.packets} ${t('packets')}`;
  return PRODUCTS[p].live ? `${o.birds} ${t('birds')}, ${o.kg} kg` : `${o.kg} kg`;
}

export function daySummary(day, t, { showRate = false } = {}) {
  const lines = [`${SETTINGS.shopName}: ${t('summaryTitle')} ${day.date}`, ''];
  for (const [p, r] of Object.entries(day.products)) {
    if (!r.active) continue;
    const amountOf = (o) => quantity(p, o, t);
    lines.push(`*${t(`product_${p}`)}*`);
    if (r.delivered.kg || r.delivered.packets) lines.push(`${t('received')}: ${amountOf(r.delivered)}`);
    lines.push(`${t('sold')}: ${amountOf(r.sold)} = ${rs(r.sold.amount)}${showRate && r.sold.ratePerKg ? ` (${r.sold.ratePerKg} ${t('rate')})` : ''}`);
    if (r.died.birds) lines.push(`${t('died')}: ${r.died.birds}`);
    if (r.stockKnown) lines.push(`${t('left')}: ${amountOf(r.close)}${PRODUCTS[p].unit === 'kg' ? ` (${t('onPaper')})` : ''}`);
    lines.push('');
  }
  const m = day.money;
  lines.push(`${t('mode_cash')} ${rs(m.salesCash)} · ${t('gpay')} ${rs(m.salesGpay + m.gpayTotal)} · ${t('mode_credit')} ${rs(m.salesCredit)}`);
  if (m.otherIncome) lines.push(`${t('otherIncome')}: ${rs(m.otherIncome)}`);
  if (m.creditPaid) lines.push(`${t('creditPaid')}: ${rs(m.creditPaid)}`);
  if (m.payoutsTotal) lines.push(`${t('paidOut')}: ${rs(m.payoutsTotal)}`);
  lines.push(`*${t('cashInHand')}: ${rs(day.close.cash)}*`);
  lines.push(`${t('creditOutstanding')}: ${rs(day.creditOutstanding)}`);
  return lines.join('\n');
}
