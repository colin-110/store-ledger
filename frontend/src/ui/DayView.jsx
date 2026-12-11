// One day, in three boxes: the cash in hand, the stock per product and the money; then the checks,
// the WhatsApp button and the day's entries. Alex taps an entry to fix or delete it.
import { useState } from 'react';
import { normalizeEntry } from '../core/ledger.js';
import { changeText, quantity, rupees } from '../core/format.js';
import { daySummary } from '../core/message.js';
import { entryTime } from '../core/credit.js';
import { useStore } from './StoreContext.js';
import EntryForm, { editable } from './EntryForm.jsx';

export default function DayView({ t, lang, worker, date, entries, ledger, settings, rateOn, save, customers }) {
  const store = useStore();
  const [open, setOpen] = useState(null); // the id of the entry tapped open
  const [armed, setArmed] = useState(false); // Delete was tapped once
  const [problem, setProblem] = useState('');
  const day = ledger.days.find((d) => d.date === date);
  // In the order they were saved, each with its time (imported pages keep their line order).
  const todays = entries.filter((e) => normalizeEntry(e).date === date)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.line ?? 0) - (b.line ?? 0));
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

      <h3 className="section-title">{t('tab_stock')}</h3>
      {Object.entries(day.products).map(([p, r]) => {
        if (!r.active) return null;
        const unit = t.products[p]?.unit;
        // "15 birds, 32 kg" shows as two lines, so the big figures stay readable on a phone.
        const lines = (o) => quantity(p, o, t).split(', ').map((x) => <span key={x}>{x}</span>);
        const notes = [
          (r.delivered.kg > 0 || r.delivered.packets > 0) && `${t('received')} ${quantity(p, r.delivered, t)}`,
          r.died.birds > 0 && `${t('died')} ${r.died.birds}`,
          ...r.changes.map((c) => `${t('stockChanged')} ${changeText(p, c.diff, t)}`),
        ].filter(Boolean);
        return (
          <div key={p} className="card tile">
            <div className="tile-head">
              <h3>{t(`product_${p}`)}</h3>
              {showRate && r.sold.ratePerKg && <small>₹{r.sold.ratePerKg}/{t(`per_${p}`).replace(/^₹\//, '')}</small>}
            </div>
            <div className="figures">
              <div className="figure left">
                <small>{t('left')}</small>
                {!r.stockKnown ? <span className="muted">{t('notCounted')}</span> : <strong>{lines(r.close)}</strong>}
                {r.stockKnown && unit === 'kg' && <small>{t('onPaper')}</small>}
              </div>
              <div className="figure">
                <small>{t('sold')}</small>
                <strong>{lines(r.sold)}</strong>
                <small>{rupees(r.sold.amount)}</small>
              </div>
            </div>
            {notes.length > 0 && <div className="notes">{notes.map((n) => <span key={n}>{n}</span>)}</div>}
          </div>
        );
      })}

      <h3 className="section-title">{t('tab_money')}</h3>
      <div className="card">
        <div className="figures">
          {money.filter(([label]) => label !== t('creditOutstanding')).map(([label, n]) => (
            <div key={label} className="figure"><small>{label}</small><strong>{rupees(n)}</strong></div>
          ))}
        </div>
        {day.creditOutstanding > 0 && (
          <div className="owed"><span>{t('creditOutstanding')}</span><strong>{rupees(day.creditOutstanding)}</strong></div>
        )}
      </div>

      {worker && <button className="primary wide" onClick={whatsapp}>{t('sendWhatsApp')}</button>}

      <div className="card">
        <strong>{t('entries')}</strong>
        <ul className="entries">
          {todays.map((raw) => {
            const e = normalizeEntry(raw);
            const title = [t(`type_${e.type}`), e.product && t(`product_${e.product}`), e.label].filter(Boolean).join(' · ');
            const details = [
              entryTime(raw), e.birds !== null && `${e.birds} ${t('birds')}`, e.packets !== null && `${e.packets} ${t(`count_${e.product}`)}`,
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
                  <EntryForm t={t} kinds={[e.type]} date={date} entries={entries} ledger={ledger} rateOn={rateOn} save={save} settings={settings} customers={customers}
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
