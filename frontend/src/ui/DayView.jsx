// One day: totals per product, money, checks, the WhatsApp button, and the day's entries (Alex can delete them).
import { Fragment, useState } from 'react';
import { normalizeEntry } from '../core/ledger.js';
import { changeText, quantity, rupees } from '../core/format.js';
import { daySummary } from '../core/message.js';
import { useStore } from './StoreContext.js';

export default function DayView({ t, lang, worker, date, entries, ledger, settings }) {
  const store = useStore();
  const [armed, setArmed] = useState(null);
  const day = ledger.days.find((d) => d.date === date);
  const todays = entries.filter((e) => normalizeEntry(e).date === date);
  const showRate = worker || settings.showRateToOwner;
  if (!day) return <p className="notice">{t('noEntries')}</p>;

  const whatsapp = () => window.open(`https://wa.me/?text=${encodeURIComponent(daySummary(day, t, { showRate: settings.showRateToOwner, lang, shopName: settings.shopName }))}`, '_blank');
  const remove = (id) => {
    if (armed !== id) return setArmed(id);
    store.deleteEntry(id);
    setArmed(null);
  };

  return (
    <>
      <div className="card">
        <h2>{rupees(day.close.cash)} <small>{t('cashInHand')}</small></h2>
        {Object.entries(day.products).map(([p, r]) => {
          if (!r.active) return null;
          const q = (o) => quantity(p, o, t);
          return (
            <div key={p} className="product">
              <h3>{t(`product_${p}`)}</h3>
              <dl>
                {(r.delivered.kg > 0 || r.delivered.packets > 0) && <><dt>{t('received')}</dt><dd>{q(r.delivered)}</dd></>}
                <dt>{t('sold')}</dt><dd>{q(r.sold)} = {rupees(r.sold.amount)}</dd>
                {showRate && r.sold.ratePerKg && <><dt>{t('rate')}</dt><dd>{r.sold.ratePerKg}</dd></>}
                {r.died.birds > 0 && <><dt>{t('died')}</dt><dd>{r.died.birds}</dd></>}
                {r.changes.map((c, i) => (
                  <Fragment key={i}><dt>{t('stockChanged')}</dt><dd>{quantity(p, c.from, t)} → {quantity(p, c.to, t)} ({changeText(p, c.diff, t)})</dd></Fragment>
                ))}
                <dt>{t('left')}</dt>
                <dd>{!r.stockKnown ? <small>{t('notCounted')}</small>
                  : t.products[p]?.unit === 'kg' ? <>{q(r.close)} <small>({t('onPaper')})</small></> : q(r.close)}</dd>
              </dl>
            </div>
          );
        })}
        <dl>
          <dt>{t('mode_cash')}</dt><dd>{rupees(day.money.salesCash)}</dd>
          <dt>{t('gpay')}</dt><dd>{rupees(day.money.salesGpay + day.money.gpayTotal)}</dd>
          <dt>{t('creditGiven')}</dt><dd>{rupees(day.money.salesCredit)}</dd>
          <dt>{t('otherIncome')}</dt><dd>{rupees(day.money.otherIncome)}</dd>
          <dt>{t('creditPaid')}</dt><dd>{rupees(day.money.creditPaid)}</dd>
          {day.money.creditOld > 0 && <><dt>{t('oldCreditAdded')}</dt><dd>{rupees(day.money.creditOld)}</dd></>}
          <dt>{t('paidOut')}</dt><dd>{rupees(day.money.payoutsTotal)}</dd>
          <dt>{t('creditOutstanding')}</dt><dd>{rupees(day.creditOutstanding)}</dd>
        </dl>
        {(day.flags.length > 0 || day.mismatches.length > 0) && (
          <div className="warn">{t('checks')}<ul>
            {day.flags.map((f) => <li key={f}>{f}</li>)}
            {day.mismatches.map((m, i) => <li key={i}>{m.what} {m.field}: {m.written} → {m.computed}</li>)}
          </ul></div>
        )}
        {worker && <button className="primary" onClick={whatsapp}>{t('sendWhatsApp')}</button>}
      </div>
      <div className="card">
        <h3>{t('entries')}</h3>
        <ul className="entries">
          {todays.map((raw) => {
            const e = normalizeEntry(raw);
            const parts = [
              t(`type_${e.type}`), e.product && t(`product_${e.product}`), e.birds && `${e.birds}`, e.packets && `${e.packets} ${t(`count_${e.product}`)}`,
              e.kg !== null && `${e.kg} kg`, e.amount !== null && rupees(e.amount), e.mode && t(`mode_${e.mode}`), e.customer, e.label, e.note,
            ].filter(Boolean);
            return (
              <li key={raw.id}>
                <span>{parts.join(' · ')}</span>
                {worker && <button className="ghost" onClick={() => remove(raw.id)}>{armed === raw.id ? t('confirmDelete') : t('delete')}</button>}
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
