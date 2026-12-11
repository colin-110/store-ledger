import { useEffect, useState } from 'react';
import { rupees, todayIso } from '../core/format.js';
import ExcelDownload from './ExcelDownload.jsx';

// The owner's Month tab: the month's totals, one line per day (tap one to open that day), and the Excel download.
const shift = (month, by) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export default function MonthView({ t, date, ledger, entries, settings, openDay }) {
  const [month, setMonth] = useState(date.slice(0, 7));
  useEffect(() => setMonth(date.slice(0, 7)), [date]);
  const days = ledger.days.filter((d) => d.date.startsWith(month));
  const total = (k) => Math.round(days.reduce((a, d) => a + d.money[k], 0) * 100) / 100;
  const last = days.at(-1);
  const name = new Date(`${month}-15T12:00:00`).toLocaleDateString(t.lang === 'ml' ? 'ml-IN' : 'en-IN', { month: 'long', year: 'numeric' });
  const figures = [
    [t('summarySales'), total('sales')], [t('cashSales'), total('salesCash')], [t('gpay'), total('salesGpay')],
    [t('creditGiven'), total('salesCredit')], [t('creditPaid'), total('creditPaid')], [t('otherIncome'), total('otherIncome')],
    [t('paidOut'), total('payoutsTotal')],
  ];
  return (
    <>
      <div className="month-head">
        <button type="button" aria-label={t('prevMonth')} onClick={() => setMonth(shift(month, -1))}>‹</button>
        <h2>{name}</h2>
        <button type="button" aria-label={t('nextMonth')} disabled={month >= todayIso().slice(0, 7)} onClick={() => setMonth(shift(month, 1))}>›</button>
      </div>
      {days.length === 0 ? <p className="notice">{t('noEntries')}</p> : (
        <>
          <div className="card">
            <div className="figures">
              {figures.map(([label, n]) => <div key={label} className="figure"><small>{label}</small><strong>{rupees(n)}</strong></div>)}
              <div className="figure left"><small>{t('cashInHand')}</small><strong>{rupees(last.close.cash)}</strong></div>
            </div>
            {last.creditOutstanding > 0 && <div className="owed"><span>{t('creditOutstanding')}</span><strong>{rupees(last.creditOutstanding)}</strong></div>}
          </div>
          <div className="card month-days">
            {/* If a figure is ever too wide for the phone, the table scrolls sideways inside its box; the page does not. */}
            <div className="scroll-x">
            <table className="days">
              <thead><tr><th>{t('date')}</th><th>{t('summarySales')}</th><th>{t('paidOut')}</th><th>{t('cashInHand')}</th></tr></thead>
              <tbody>
                {days.map((d) => (
                  <tr key={d.date} onClick={() => openDay(d.date)}>
                    <td>{Number(d.date.slice(8))}</td><td>{rupees(d.money.sales)}</td><td>{rupees(d.money.payoutsTotal)}</td><td>{rupees(d.close.cash)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        </>
      )}
      <ExcelDownload t={t} date={date} ledger={ledger} entries={entries} settings={settings} />
    </>
  );
}
