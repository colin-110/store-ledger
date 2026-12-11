import { useMemo, useState } from 'react';
import { rupees, todayIso } from '../core/format.js';
import {
  canPickContacts, cleanPhone, contactSaves, creditCustomers, entryTime, findCustomer, longDay, pickContacts,
  reminderText, showDate, showPhone, whatsappLink,
} from '../core/credit.js';
import { useStore } from './StoreContext.js';
import { copyPhoto, reminderBlob, sendReminderPhoto } from './reminderPhoto.js';

// Who owes the shop, and how much. Shown under the Money tab (and to the owner).
// Tapping a name opens that customer: every credit line with its date and time and, for Alex,
// their number and a reminder: one tap copies the photo and opens their WhatsApp chat with the text typed in.
// The owner sees no numbers.
export default function Credit({ t, ledger, entries, customers = [], worker, settings }) {
  const store = useStore();
  const [open, setOpen] = useState(null);
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState(null);
  const { owing, rest } = useMemo(() => creditCustomers(ledger, customers), [ledger, customers]);
  const creditNames = Object.keys(ledger.creditHistory);
  // Not awaited: with no signal Firestore keeps the change on the phone and sends it later.
  const fail = (err) => setMsg({ error: err.message ?? String(err) });
  const saveCustomer = (id, fields) => store.saveCustomer(id, fields).catch(fail);

  const sync = async () => {
    setMsg(null);
    const picked = await pickContacts(true);
    if (!picked.length) return;
    const saves = contactSaves(picked, customers, creditNames);
    saves.forEach((s) => saveCustomer(s.id, s.fields));
    setMsg({ ok: saves.length ? t('contactsSaved').replace('{n}', saves.length) : t('contactsNone') });
  };

  const row = open && [...owing, ...rest].find((r) => r.name === open);
  if (row) {
    return (
      <Person t={t} row={row} entries={entries} worker={worker} settings={settings} saveCustomer={saveCustomer}
        remove={(id) => { store.deleteCustomer(id).catch(fail); setOpen(null); }} close={() => setOpen(null)} msg={msg} />
    );
  }

  const line = (r) => (
    <li key={r.name}>
      <button type="button" className="entry" onClick={() => { setMsg(null); setOpen(r.name); }}>
        <span className="entry-title">{r.name}</span>
        {r.balance > 0 && <span className="entry-amount">{rupees(r.balance)}</span>}
        {worker && <small className="entry-details">{r.saved?.phone ? showPhone(r.saved.phone) : t('noNumber')}</small>}
      </button>
    </li>
  );
  return (
    <>
      <div className="card">
        <strong>{t('tab_credit')}</strong>
        {worker && (
          <div className="row">
            {canPickContacts() && <button type="button" onClick={sync}>{t('syncContacts')}</button>}
            <button type="button" onClick={() => { setMsg(null); setAdding(true); }}>{t('addCustomer')}</button>
          </div>
        )}
        {adding && (
          <NumberForm t={t} customers={customers} onCancel={() => setAdding(false)}
            onSave={(fields) => { saveCustomer(null, fields); setAdding(false); }} />
        )}
        {msg && <div className={msg.error ? 'error' : 'ok'}>{msg.error ?? msg.ok}</div>}
        {owing.length ? <ul className="entries">{owing.map(line)}</ul> : <p className="muted">{t('nobodyOwes')}</p>}
        {rest.length > 0 && (
          <details>
            <summary>{t('paidUp')} ({rest.length})</summary>
            <ul className="entries">{rest.map(line)}</ul>
          </details>
        )}
      </div>
      {ledger.creditFromBefore.length > 0 && (
        <div className="card">
          <h3>{t('creditFromBefore')}</h3>
          <table>
            <tbody>{ledger.creditFromBefore.map((c) => <tr key={c.customer}><td>{c.customer}</td><td>{rupees(c.amount)}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </>
  );
}

// One customer's page.
function Person({ t, row, entries, worker, settings, saveCustomer, remove, close, msg }) {
  const [editing, setEditing] = useState(false);
  const [armed, setArmed] = useState(false);
  const [sent, setSent] = useState(null);
  const phone = worker ? row.saved?.phone : null;
  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const details = { t, shop: settings.shopName, name: row.name, amount: row.balance, upiId: settings.upiId, day: longDay(todayIso(), t.lang) };
  const text = reminderText(t, details);
  const share = async () => {
    setSent(null);
    try {
      if ((await sendReminderPhoto(details, text)) === 'saved') setSent({ ok: t('photoSaved') });
    } catch (err) {
      setSent({ error: err.message });
    }
  };
  // The photo is copied first (still inside the tap), then WhatsApp opens on this customer's chat.
  const remind = async () => {
    setSent(null);
    const copied = await copyPhoto(reminderBlob(details));
    const chat = window.open(whatsappLink(phone, text), '_blank');
    if (chat) chat.opener = null;
    setSent({ copied, blocked: !chat });
  };
  const label = (h) => (h.type === 'sale' ? t('creditGiven') : t(`type_${h.type}`));
  return (
    <div className="card person">
      <button type="button" className="ghost back" onClick={close}>‹ {t('tab_credit')}</button>
      <h2>{row.name}</h2>
      <div className="owed"><span>{t('owes')}</span><strong>{rupees(Math.max(row.balance, 0))}</strong></div>
      {worker && <p className="phone">{phone ? showPhone(phone) : <span className="muted">{t('noNumber')}</span>}</p>}
      {worker && row.balance > 0 && (
        <div className="reminder">
          <small>{t('sendReminder')}</small>
          {phone
            ? <button type="button" className="primary" onClick={remind}>{t('remindWhatsApp')}</button>
            : <button type="button" className="primary" onClick={share}>{t('sharePhoto')}</button>}
          {!phone && <small>{t('noNumberHint')}</small>}
          {!settings.upiId && <small>{t('upiMissing')}</small>}
          {sent?.copied && <div className="ok">{t('photoCopied')}</div>}
          {sent && 'copied' in sent && !sent.copied && (
            <div className="row">
              <small>{t('photoNotCopied')}</small>
              <button type="button" onClick={share}>{t('sharePhoto')}</button>
            </div>
          )}
          {sent?.blocked && <a className="button" href={whatsappLink(phone, text)} target="_blank" rel="noreferrer">{t('openWhatsApp')}</a>}
          {sent && !('copied' in sent) && <div className={sent.error ? 'error' : 'ok'}>{sent.error ?? sent.ok}</div>}
        </div>
      )}
      {worker && !editing && <button type="button" onClick={() => setEditing(true)}>{phone ? t('changeNumber') : t('addNumber')}</button>}
      {worker && editing && (
        <NumberForm t={t} name={row.name} phone={phone} onCancel={() => setEditing(false)}
          onSave={({ phone: p }) => {
            if (row.saved) saveCustomer(row.saved.id, { phone: p });
            else if (p) saveCustomer(null, { name: row.name, phone: p });
            setEditing(false);
          }} />
      )}
      {msg?.error && <div className="error">{msg.error}</div>}
      {row.history.length > 0 && (
        <ul className="entries">
          {[...row.history].reverse().map((h, i) => (
            <li key={h.id ?? i}>
              <div className="entry">
                <span className="entry-title">{[label(h), h.product && t(`product_${h.product}`)].filter(Boolean).join(' · ')}</span>
                <span className="entry-amount">{h.type === 'credit_paid' ? '−' : '+'}{rupees(h.amount)}</span>
                <small className="entry-details">
                  {[showDate(h.date), entryTime(byId.get(h.id)), h.mode && h.type === 'credit_paid' && t(`mode_${h.mode}`), `${t('balance')} ${rupees(Math.max(h.balance, 0))}`].filter(Boolean).join(' · ')}
                </small>
              </div>
            </li>
          ))}
        </ul>
      )}
      {/* A name saved by mistake (nothing on credit) can be taken off the list. */}
      {worker && row.saved && row.history.length === 0 && (
        <button type="button" className="danger" onClick={() => (armed ? remove(row.saved.id) : setArmed(true))}>
          {armed ? t('confirmDelete') : t('removeCustomer')}
        </button>
      )}
    </div>
  );
}

// A name and number to save. With name given, only the number is asked (an empty number removes it).
function NumberForm({ t, name: fixedName, phone, customers = [], onSave, onCancel }) {
  const [name, setName] = useState('');
  const [typed, setTyped] = useState(showPhone(phone));
  const [problem, setProblem] = useState(null);
  const pick = async () => {
    const [c] = await pickContacts(false);
    if (!c) return;
    const tel = (c.tel ?? []).map(cleanPhone).find(Boolean);
    if (tel) setTyped(showPhone(tel));
    if (!fixedName && c.name?.[0]) setName(c.name[0]);
  };
  const submit = (ev) => {
    ev.preventDefault();
    const who = fixedName ?? name.trim().replace(/\s+/g, ' ');
    const p = cleanPhone(typed);
    if (!who) return setProblem(t('productNameNeeded'));
    if (!fixedName && findCustomer(customers, who)) return setProblem(t('nameTaken'));
    if (!p && (typed.trim() || !fixedName)) return setProblem(t('phoneBad'));
    onSave(fixedName ? { phone: p } : { name: who.slice(0, 200), phone: p });
  };
  return (
    <form onSubmit={submit} className="number-form">
      {!fixedName && <label>{t('name')}<input value={name} onChange={(e) => setName(e.target.value)} /></label>}
      <label>{t('phone')}<input type="tel" inputMode="tel" value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
      {canPickContacts() && <button type="button" onClick={pick}>{t('pickContact')}</button>}
      {problem && <div className="error">{problem}</div>}
      <div className="row">
        <button type="button" onClick={onCancel}>{t('cancel')}</button>
        <button type="submit" className="primary">{t('save')}</button>
      </div>
    </form>
  );
}
