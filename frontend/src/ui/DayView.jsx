// One day, in three boxes: the cash in hand, the stock per product and the money; then the checks,
// the WhatsApp button and the day's entries. Alex taps an entry to fix or delete it.
import { Fragment, useState } from 'react';
import { normalizeEntry } from '../core/ledger.js';
import { changeText, quantity, rupees } from '../core/format.js';
import { daySummary } from '../core/message.js';
import { useStore } from './StoreContext.js';
import EntryForm, { editable } from './EntryForm.jsx';

export default function DayView({ t, lang, worker, date, entries, ledger, settings, rateOn, save }) {
  const store = useStore();
  const [open, setOpen] = useState(null); // the id of the entry tapped open
  const [armed, setArmed] = useState(false); // Delete was tapped once
  const [problem, setProblem] = useState('');
  const day = ledger.days.find((d) => d.date === date);
  const todays = entries.filter((e) => normalizeEntry(e).date === date);
  const showRate = worker || settings.showRateToOwner;
  if (!day) return <p className="notice">{t('noEntries')}</p>;

  const whatsapp = () => window.open(`https://wa.me/?text=${encodeURIComponent(daySummary(day, t, { showRate: settings.showRateToOwner, lang, shopName: settings.shopName }))}`, '_blank');
  const toggle = (id) => { setOpen(open === id ? null : id); setArmed(false); setProblem(''); };
  // Not awaited: with no signal the change is kept on the phone and sent later.
  const change = (id, fields) => {
    store.updateEntry(id, fields).catch((err) => setProblem(err.message));
    setOpen(null);
  };
  const remove = (id) => {
    if (!armed) return setArmed(true);
    store.deleteEntry(id).catch((err) => setProblem(err.message));
    setOpen(null);
    setArmed(false);
  };

  const m = day.money;
  // Money rows that are ₹0 are left out, except the cash taken.
  const money = [
    [t('mode_cash'), m.salesCash, true], [t('gpay'), m.salesGpay + m.gpayTotal], [t('creditGiven'), m.salesCredit],
    [t('otherIncome'), m.otherIncome], [t('creditPaid'), m.creditPaid], [t('oldCreditAdded'), m.creditOld],
    [t('paidOut'), m.payoutsTotal], [t('creditOutstanding'), day.creditOutstanding],
  ].filter(([, n, always]) => always || n);

  return (
    <>
      <div className="card summary">
        <h2>{rupees(day.close.cash)} <small>{t('cashInHand')}</small></h2>
        <p>{t('summarySales')} {rupees(m.sales)} · {t('paidOut')} {rupees(m.payoutsTotal)}</p>
      </div>

      {(day.flags.length > 0 || day.mismatches.length > 0) && (
        <div className="card warn">{t('checks')}<ul>
          {day.flags.map((f) => <li key={f}>{f}</li>)}
          {day.mismatches.map((x, i) => <li key={i}>{x.what} {x.field}: {x.written} → {x.computed}</li>)}
        </ul></div>
      )}

      <div className="card">
        <strong>{t('tab_stock')}</strong>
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
      </div>

      <div className="card">
        <strong>{t('tab_money')}</strong>
        <dl>{money.map(([label, n]) => <Fragment key={label}><dt>{label}</dt><dd>{rupees(n)}</dd></Fragment>)}</dl>
      </div>

      {worker && <button className="primary wide" onClick={whatsapp}>{t('sendWhatsApp')}</button>}

      <div className="card">
        <strong>{t('entries')}</strong>
        <ul className="entries">
          {todays.map((raw) => {
            const e = normalizeEntry(raw);
            const title = [t(`type_${e.type}`), e.product && t(`product_${e.product}`), e.label].filter(Boolean).join(' · ');
            const details = [
              e.birds !== null && `${e.birds} ${t('birds')}`, e.packets !== null && `${e.packets} ${t(`count_${e.product}`)}`,
              e.kg !== null && `${e.kg} kg`, e.mode && t(`mode_${e.mode}`), e.customer, e.note,
            ].filter(Boolean).join(' · ');
            const text = (
              <>
                <span className="entry-title">{title}</span>
                {e.amount !== null && <span className="entry-amount">{rupees(e.amount)}</span>}
                {details && <small className="entry-details">{details}</small>}
              </>
            );
            if (!worker) return <li key={raw.id}><div className="entry">{text}</div></li>;
            const isOpen = open === raw.id;
            const del = <button type="button" className="danger" onClick={() => remove(raw.id)}>{armed ? t('confirmDelete') : t('delete')}</button>;
            return (
              <li key={raw.id} className={isOpen ? 'open' : ''}>
                <button type="button" className="entry" aria-expanded={isOpen} onClick={() => toggle(raw.id)}>{text}</button>
                {isOpen && (editable(e.type) ? (
                  <EntryForm t={t} kinds={[e.type]} date={date} entries={entries} ledger={ledger} rateOn={rateOn} save={save} settings={settings}
                    editing={raw} onSave={(fields) => change(raw.id, fields)} onCancel={() => toggle(raw.id)}>{del}</EntryForm>
                ) : (
                  <div className="row">{del}<button type="button" onClick={() => toggle(raw.id)}>{t('cancel')}</button></div>
                ))}
              </li>
            );
          })}
        </ul>
        {problem && <div className="error">{problem}</div>}
      </div>
    </>
  );
}
