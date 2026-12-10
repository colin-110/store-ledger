import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { addDoc, collection, deleteDoc, doc, getDoc, onSnapshot, serverTimestamp, writeBatch } from 'firebase/firestore';
import { auth, configured, db } from './firebase.js';
import { makeT } from './i18n.js';
import { checkEntry, commonValues, computeLedger, normalizeEntry, PRODUCTS, SETTINGS, suggestAmount } from './ledger.js';
import { parseCsv, toCsv } from './csv.js';
import { daySummary } from './summary.js';

const todayIso = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time
const rs = (n) => `₹${Number(n ?? 0).toLocaleString('en-IN')}`;

function useLang() {
  const [lang, setLang] = useState(() => localStorage.getItem('lang') || 'ml');
  useEffect(() => localStorage.setItem('lang', lang), [lang]);
  return [lang, setLang];
}

export default function App() {
  const [lang, setLang] = useLang();
  const t = makeT(lang);
  return (
    <div className="app">
      <header>
        <strong>{t('appName')}</strong>
        <button className="ghost" onClick={() => setLang(lang === 'ml' ? 'en' : 'ml')}>{t('language')}</button>
      </header>
      {configured ? <Main t={t} lang={lang} /> : <p className="notice">{t('notConfigured')}</p>}
    </div>
  );
}

function Main({ t }) {
  const [user, setUser] = useState(undefined);
  const [role, setRole] = useState(undefined);
  const [entries, setEntries] = useState(null);

  useEffect(() => onAuthStateChanged(auth, setUser), []);
  useEffect(() => {
    if (!user) return setRole(user === null ? null : undefined);
    getDoc(doc(db, 'users', user.uid))
      .then((snap) => setRole(snap.data()?.role ?? null))
      .catch(() => setRole(null));
  }, [user]);
  useEffect(() => {
    if (role !== 'worker' && role !== 'owner') return;
    return onSnapshot(collection(db, 'entries'), (snap) => setEntries(snap.docs.map((d) => ({ id: d.id, ...d.data() }))));
  }, [role]);

  if (user === undefined || (user && role === undefined)) return <p className="notice">{t('loading')}</p>;
  if (!user) return <SignIn t={t} />;
  if (!role) return <p className="notice">{t('noRole')} <button onClick={() => signOut(auth)}>{t('signOut')}</button></p>;
  if (!entries) return <p className="notice">{t('loading')}</p>;
  return <Shop t={t} role={role} entries={entries} user={user} />;
}

function SignIn({ t }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const submit = (e) => {
    e.preventDefault();
    signInWithEmailAndPassword(auth, email.trim(), password).catch((err) => setError(err.code));
  };
  return (
    <form className="card" onSubmit={submit}>
      <label>{t('email')}<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></label>
      <label>{t('password')}<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></label>
      {error && <p className="error">{error}</p>}
      <button className="primary">{t('signIn')}</button>
    </form>
  );
}

function Shop({ t, role, entries, user }) {
  const worker = role === 'worker';
  const tabs = worker ? ['sale', 'stock', 'money', 'today', 'credit', 'history', 'import'] : ['today', 'history', 'credit'];
  const [tab, setTab] = useState(tabs[0]);
  const [date, setDate] = useState(todayIso());
  const ledger = useMemo(() => computeLedger(entries), [entries]);
  const save = (entry) =>
    addDoc(collection(db, 'entries'), { ...entry, createdBy: user.uid, createdAt: serverTimestamp(), source: 'app' });

  return (
    <>
      <nav>
        {tabs.map((k) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t(`tab_${k}`)}</button>
        ))}
      </nav>
      {['sale', 'stock', 'money', 'today'].includes(tab) && (
        <label className="date">{t('date')}<input type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value || todayIso())} /></label>
      )}
      {tab === 'sale' && <EntryForm t={t} kinds={['sale']} date={date} entries={entries} ledger={ledger} save={save} />}
      {tab === 'stock' && <EntryForm t={t} kinds={['delivery', 'death']} date={date} entries={entries} ledger={ledger} save={save} />}
      {tab === 'money' && <EntryForm t={t} kinds={['payout', 'other_income', 'credit_paid']} date={date} entries={entries} ledger={ledger} save={save} />}
      {tab === 'today' && <DayView t={t} worker={worker} date={date} entries={entries} ledger={ledger} />}
      {tab === 'history' && <History t={t} ledger={ledger} open={(d) => { setDate(d); setTab('today'); }} />}
      {tab === 'credit' && <Credit t={t} ledger={ledger} />}
      {tab === 'import' && <Import t={t} entries={entries} user={user} />}
      <p className="foot"><button className="ghost" onClick={() => signOut(auth)}>{t('signOut')}</button></p>
    </>
  );
}

const FIELDS = {
  sale: ['product', 'birds', 'kg', 'amount', 'mode', 'customer'],
  delivery: ['product', 'birds', 'kg', 'note'],
  death: ['birds', 'kg', 'note'],
  payout: ['label', 'amount'],
  other_income: ['label', 'amount'],
  credit_paid: ['customer', 'amount', 'mode'],
};
const blank = { product: 'chicken', birds: '', kg: '', amount: '', mode: 'cash', customer: '', label: '', note: '' };

function EntryForm({ t, kinds, date, entries, ledger, save }) {
  const [kind, setKind] = useState(kinds[0]);
  const [f, setF] = useState(blank);
  const [amountTouched, setAmountTouched] = useState(false);
  const [errors, setErrors] = useState([]);
  const [flash, setFlash] = useState('');
  const set = (k, v) => setF((old) => ({ ...old, [k]: v }));

  const product = kind === 'death' ? 'chicken' : f.product;
  const live = PRODUCTS[product]?.live;
  const fields = FIELDS[kind].filter(
    (k) => !(k === 'birds' && !live) && !(k === 'customer' && kind === 'sale' && f.mode !== 'credit')
  );

  // Type-or-pick lists, built from what has been entered before.
  const kgChoices = useMemo(() => commonValues(entries, 'kg', { type: kind === 'death' ? 'sale' : kind, product }), [entries, kind, product]);
  const labelChoices = useMemo(() => commonValues(entries, 'label', { type: kind }), [entries, kind]);
  const customers = useMemo(() => {
    const names = new Set(ledger.creditBalances.map((c) => c.customer));
    for (const e of entries) if (e.customer) names.add(e.customer);
    return [...names].sort();
  }, [entries, ledger]);

  const suggestion = kind === 'sale' ? suggestAmount(Number(f.kg), product) : null;
  useEffect(() => {
    if (kind === 'sale' && !amountTouched) set('amount', suggestion ?? '');
  }, [suggestion, kind, amountTouched]);

  const submit = (e) => {
    e.preventDefault();
    const raw = { date, type: kind };
    for (const k of FIELDS[kind]) raw[k] = fields.includes(k) ? f[k] : '';
    if (kind === 'death') raw.product = 'chicken';
    if (kind === 'sale' && f.mode !== 'credit') raw.customer = '';
    const entry = normalizeEntry(raw);
    const check = checkEntry(entry);
    if (check.errors.length) return setErrors(check.errors.map((x) => x.message));
    setErrors([]);
    // Not awaited: with no signal the entry is kept on the phone and sent later.
    save(entry).catch((err) => setErrors([err.message]));
    setF({ ...blank, product: f.product, mode: kind === 'credit_paid' ? 'cash' : f.mode === 'credit' ? 'cash' : f.mode });
    setAmountTouched(false);
    setFlash(check.warnings.length ? `${t('saved')}: ${check.warnings.map((w) => w.message).join('; ')}` : t('saved'));
    setTimeout(() => setFlash(''), 4000);
  };

  return (
    <form className="card" onSubmit={submit}>
      {kinds.length > 1 && (
        <Chips value={kind} options={kinds} label={(k) => t(`type_${k}`)} onChange={(k) => { setKind(k); setErrors([]); }} />
      )}
      {fields.includes('product') && (
        <Chips value={f.product} options={Object.keys(PRODUCTS)} label={(p) => t(`product_${p}`)} onChange={(p) => set('product', p)} />
      )}
      {fields.includes('birds') && (
        <label>{t('birds')}
          <div className="row">
            {[1, 2, 3].map((n) => (
              <button type="button" key={n} className={String(f.birds) === String(n) ? 'chip on' : 'chip'} onClick={() => set('birds', n)}>{n}</button>
            ))}
            <input inputMode="numeric" value={f.birds} onChange={(e) => set('birds', e.target.value)} />
          </div>
        </label>
      )}
      {fields.includes('kg') && (
        <label>{t('kg')}
          <input inputMode="decimal" list="kg-list" value={f.kg} onChange={(e) => set('kg', e.target.value)} />
          <datalist id="kg-list">{kgChoices.map((v) => <option key={v} value={v} />)}</datalist>
        </label>
      )}
      {fields.includes('label') && (
        <label>{t('label')}
          <input list="label-list" value={f.label} onChange={(e) => set('label', e.target.value)} />
          <datalist id="label-list">{labelChoices.map((v) => <option key={v} value={v} />)}</datalist>
        </label>
      )}
      {fields.includes('mode') && (
        <Chips value={f.mode} options={kind === 'sale' ? ['cash', 'gpay', 'credit'] : ['cash', 'gpay']} label={(m) => t(`mode_${m}`)} onChange={(m) => set('mode', m)} />
      )}
      {fields.includes('customer') && (
        <label>{t('customer')}
          <input list="customer-list" value={f.customer} onChange={(e) => set('customer', e.target.value)} />
          <datalist id="customer-list">{customers.map((v) => <option key={v} value={v} />)}</datalist>
        </label>
      )}
      {fields.includes('amount') && (
        <label>{kind === 'sale' || kind === 'credit_paid' ? t('amount') : t('amountOut')}
          {suggestion !== null && <small> ({t('suggested')} {rs(suggestion)})</small>}
          <input inputMode="numeric" value={f.amount} onChange={(e) => { setAmountTouched(true); set('amount', e.target.value); }} />
        </label>
      )}
      {fields.includes('note') && (
        <label>{t('note')}<input value={f.note} onChange={(e) => set('note', e.target.value)} /></label>
      )}
      {errors.length > 0 && <div className="error">{t('fixThese')}<ul>{errors.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {flash && <p className="ok">{flash}</p>}
      <button className="primary">{t('save')}</button>
    </form>
  );
}

function Chips({ value, options, label, onChange }) {
  return (
    <div className="row">
      {options.map((o) => (
        <button type="button" key={o} className={value === o ? 'chip on' : 'chip'} onClick={() => onChange(o)}>{label(o)}</button>
      ))}
    </div>
  );
}

function DayView({ t, worker, date, entries, ledger }) {
  const [armed, setArmed] = useState(null);
  const day = ledger.days.find((d) => d.date === date);
  const todays = entries.filter((e) => normalizeEntry(e).date === date);
  const showRate = worker || SETTINGS.showRateToOwner;
  if (!day) return <p className="notice">{t('noEntries')}</p>;

  const whatsapp = () => window.open(`https://wa.me/?text=${encodeURIComponent(daySummary(day, t, { showRate: SETTINGS.showRateToOwner }))}`, '_blank');
  const remove = (id) => {
    if (armed !== id) return setArmed(id);
    deleteDoc(doc(db, 'entries', id));
    setArmed(null);
  };

  return (
    <>
      <div className="card">
        <h2>{rs(day.close.cash)} <small>{t('cashInHand')}</small></h2>
        {Object.entries(day.products).map(([p, r]) => {
          if (!r.sold.count && !r.delivered.kg && !r.close.kg && !r.died.birds) return null;
          const live = PRODUCTS[p].live;
          const q = (o) => (live ? `${o.birds} · ${o.kg} kg` : `${o.kg} kg`);
          return (
            <div key={p} className="product">
              <h3>{t(`product_${p}`)}</h3>
              <dl>
                {r.delivered.kg > 0 && <><dt>{t('received')}</dt><dd>{q(r.delivered)}</dd></>}
                <dt>{t('sold')}</dt><dd>{q(r.sold)} = {rs(r.sold.amount)}</dd>
                {showRate && r.sold.ratePerKg && <><dt>{t('rate')}</dt><dd>{r.sold.ratePerKg}</dd></>}
                {r.died.birds > 0 && <><dt>{t('died')}</dt><dd>{r.died.birds}</dd></>}
                <dt>{t('left')}</dt><dd>{live ? `${r.close.birds} · ` : ''}~{r.close.kg} kg <small>({t('onPaper')})</small></dd>
              </dl>
            </div>
          );
        })}
        <dl>
          <dt>{t('mode_cash')}</dt><dd>{rs(day.money.salesCash)}</dd>
          <dt>{t('gpay')}</dt><dd>{rs(day.money.salesGpay + day.money.gpayTotal)}</dd>
          <dt>{t('creditGiven')}</dt><dd>{rs(day.money.salesCredit)}</dd>
          <dt>{t('otherIncome')}</dt><dd>{rs(day.money.otherIncome)}</dd>
          <dt>{t('creditPaid')}</dt><dd>{rs(day.money.creditPaid)}</dd>
          <dt>{t('paidOut')}</dt><dd>{rs(day.money.payoutsTotal)}</dd>
          <dt>{t('creditOutstanding')}</dt><dd>{rs(day.creditOutstanding)}</dd>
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
              t(`type_${e.type}`), e.product && t(`product_${e.product}`), e.birds && `${e.birds}`,
              e.kg !== null && `${e.kg} kg`, e.amount !== null && rs(e.amount), e.mode && t(`mode_${e.mode}`), e.customer, e.label, e.note,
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

function History({ t, ledger, open }) {
  return (
    <div className="card">
      <table>
        <thead><tr><th>{t('date')}</th><th>{t('sold')}</th><th>{t('left')}</th><th>{t('cashInHand')}</th><th /></tr></thead>
        <tbody>
          {[...ledger.days].reverse().map((d) => (
            <tr key={d.date} onClick={() => open(d.date)}>
              <td>{d.date.slice(5)}</td>
              <td>{rs(d.money.sales)}</td>
              <td>{d.products.chicken.close.birds} · ~{d.products.chicken.close.kg}</td>
              <td>{rs(d.close.cash)}</td>
              <td>{d.flags.length + d.mismatches.length > 0 ? '⚠' : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Credit({ t, ledger }) {
  if (!ledger.creditBalances.length) return <p className="notice">{t('nobodyOwes')}</p>;
  return (
    <div className="card">
      <table>
        <thead><tr><th>{t('customer')}</th><th>{t('owes')}</th></tr></thead>
        <tbody>{ledger.creditBalances.map((c) => <tr key={c.customer}><td>{c.customer}</td><td>{rs(c.balance)}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

function Import({ t, entries, user }) {
  const [rows, setRows] = useState(null);
  const [status, setStatus] = useState('');
  const preview = useMemo(() => (rows ? computeLedger(rows) : null), [rows]);
  const already = entries.some((e) => e.source === 'csv');

  const read = async (file) => {
    setStatus('');
    setRows(parseCsv(await file.text()));
  };
  const upload = async () => {
    const good = rows.map(normalizeEntry).filter((e) => !checkEntry(e).errors.length);
    for (let i = 0; i < good.length; i += 400) {
      const batch = writeBatch(db);
      for (const e of good.slice(i, i + 400)) {
        const { id, ...data } = e;
        batch.set(doc(collection(db, 'entries')), { ...data, createdBy: user.uid, createdAt: serverTimestamp(), source: 'csv' });
      }
      await batch.commit();
    }
    setStatus(`${t('importDone')}: ${good.length}`);
    setRows(null);
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([toCsv(entries.map(normalizeEntry))], { type: 'text/csv' }));
    Object.assign(document.createElement('a'), { href: url, download: `ledger-${todayIso()}.csv` }).click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="card">
      <h3>{t('importTitle')}</h3>
      <input type="file" accept=".csv,text/csv" onChange={(e) => e.target.files[0] && read(e.target.files[0])} />
      {preview && (
        <>
          <p>{rows.length} {t('importRows')}, {preview.rejected.length} {t('importRejected')}</p>
          {preview.rejected.length > 0 && <ul className="error">{preview.rejected.map((r, i) => <li key={i}>line {r.entry.line}: {r.errors.map((e) => e.message).join('; ')}</li>)}</ul>}
          {already && <p className="warn">{t('importAlready')}</p>}
          <button className="primary" onClick={upload}>{t('importUpload')}</button>
        </>
      )}
      {status && <p className="ok">{status}</p>}
      <hr />
      <button onClick={download}>{t('exportCsv')}</button>
    </div>
  );
}
