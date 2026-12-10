// The day's message for the owner, in the language chosen on the phone.
import { PRODUCTS, SETTINGS } from './ledger.js';

const rs = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

export function daySummary(day, t, { showRate = false } = {}) {
  const lines = [`${SETTINGS.shopName}: ${t('summaryTitle')} ${day.date}`, ''];
  for (const [p, r] of Object.entries(day.products)) {
    if (!r.sold.count && !r.delivered.kg && !r.close.kg && !r.died.birds) continue;
    const live = PRODUCTS[p].live;
    const amountOf = (o) => (live ? `${o.birds} ${t('birds')}, ${o.kg} kg` : `${o.kg} kg`);
    lines.push(`*${t(`product_${p}`)}*`);
    if (r.delivered.kg) lines.push(`${t('received')}: ${amountOf(r.delivered)}`);
    lines.push(`${t('sold')}: ${amountOf(r.sold)} = ${rs(r.sold.amount)}${showRate && r.sold.ratePerKg ? ` (${r.sold.ratePerKg} ${t('rate')})` : ''}`);
    if (r.died.birds) lines.push(`${t('died')}: ${r.died.birds}`);
    lines.push(`${t('left')}: ${live ? `${r.close.birds} ${t('birds')}, ` : ''}~${r.close.kg} kg (${t('onPaper')})`);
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
