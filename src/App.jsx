import { Fragment, useEffect, useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { configured, db } from './firebase.js';
import { makeT } from './i18n.js';
import { checkEntry, commonValues, computeLedger, normalizeEntry, PRODUCTS, rateLookup, SETTINGS, suggestAmount } from './ledger.js';
import { parseCsv, toCsv } from './csv.js';
import { daySummary, quantity } from './summary.js';

const todayIso = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time
const rs = (n) => `₹${Number(n ?? 0).toLocaleString('en-IN')}`;

// The address decides the screens: /alex = Alex's entry screens, anything else = the owner's read-only view.
const isWorker = /^\/alex\/?$/.test(window.location.pathname);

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

function Main({ t, lang }) {
  const [entries, setEntries] = useState(null);
  const [error, setError] = useState(null);
  useEffect(
    () =>
      onSnapshot(
        collection(db, 'entries'),
        (snap) =>
          setEntries(
            snap.docs.map((d) => {
              // serverTimestamps 'estimate': an entry saved offline still has a time, so the day's order is right.
              const data = d.data({ serverTimestamps: 'estimate' });
              return { id: d.id, ...data, order: data.createdAt?.toMillis?.() ?? null };
            })
          ),
        (err) => setError(err.code)
      ),
    []
  );
  if (error) return <p className="notice error">{error}</p>;
  if (!entries) return <p className="notice">{t('loading')}</p>;
  return <Shop t={t} lang={lang} worker={isWorker} entries={entries} />;
}

function Shop({ t, lang, worker, entries }) {
  const tabs = worker ? ['sale', 'stock', 'money', 'today', 'credit', 'history', 'import'] : ['today', 'history', 'credit'];
  const [tab, setTab] = useState(tabs[0]);
  const [date, setDate] = useState(todayIso());
  const ledger = useMemo(() => computeLedger(entries), [entries]);
  const rateOn = useMemo(() => rateLookup(entries), [entries]);
  // "order" is worked out from createdAt when reading, so it is not stored.
  const save = ({ order, ...entry }) => addDoc(collection(db, 'entries'), { ...entry, createdAt: serverTimestamp(), source: 'app' });
  const formProps = { t, date, entries, ledger, rateOn, save };
  // Prices change daily: on Alex's screens, the first thing each morning is today's rates.
  // Nothing else is shown until they are saved. The owner's screens never ask.
  const today = todayIso();
  const ratesSetToday = entries.some((e) => e.type === 'rate' && normalizeEntry(e).date === today);
  if (worker && !ratesSetToday) return <RateBox t={t} date={today} entries={entries} rateOn={rateOn} save={save} first />;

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
      {['sale', 'stock', 'money'].includes(tab) && <DayStrip t={t} date={date} ledger={ledger} rateOn={rateOn} />}
      {tab === 'sale' && <RateBox t={t} date={date} entries={entries} rateOn={rateOn} save={save} first={false} />}
      {tab === 'sale' && <EntryForm {...formProps} kinds={['sale']} />}
      {tab === 'stock' && <EntryForm {...formProps} kinds={['delivery', 'death', 'count']} />}
      {tab === 'money' && <EntryForm {...formProps} kinds={['payout', 'other_income', 'credit_paid']} />}
      {tab === 'today' && <DayView t={t} lang={lang} worker={worker} date={date} entries={entries} ledger={ledger} />}
      {tab === 'history' && <History t={t} ledger={ledger} open={(d) => { setDate(d); setTab('today'); }} />}
      {tab === 'credit' && <Credit t={t} ledger={ledger} />}
      {tab === 'import' && <Import t={t} entries={entries} />}
    </>
  );
}

// Always on top of the entry screens: the day's rates, the stock left and the cash in hand,
// updated with every entry, so a wrong rate or a wrong count is seen at once.
function DayStrip({ t, date, ledger, rateOn }) {
  const day = ledger.days.find((d) => d.date === date);
  const before = day ? null : ledger.days.filter((d) => d.date < date).at(-1);
  if (!day && !before) return null;
  const products = (day ?? before).products;
  const cash = (day ?? before).close.cash;
  const unitLabel = (p) => t(PRODUCTS[p].unit === 'packet' ? 'perPacket' : 'perKg');
  return (
    <div className="strip">
      <table>
        <tbody>
          {Object.keys(PRODUCTS).map((p) => {
            const r = products[p];
            const rate = rateOn(date, p);
            if (!r.stockKnown && !rate && !(day && r.sold.count)) return null;
            return (
              <tr key={p}>
                <th>{t(`product_${p}`)}</th>
                <td>{rate ? `₹${rate} ${unitLabel(p)}` : '—'}</td>
                <td>{r.stockKnown ? `${t('left')} ${quantity(p, r.close, t)}` : ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <strong>{t('cashInHand')}: {rs(cash)}</strong>
    </div>
  );
}

// The day's rate per product, filled in with the last rate set. Before the day's first sale (first = true)
// Alex saves all of them with one button; after that each one can be changed on its own.
function RateBox({ t, date, entries, rateOn, save, first }) {
  const current = (p) => rateOn(date, p) ?? '';
  const [values, setValues] = useState({});
  const [flash, setFlash] = useState('');
  useEffect(() => setValues(Object.fromEntries(Object.keys(PRODUCTS).map((p) => [p, current(p)]))), [date, rateOn]);

  const toEntry = (p) => normalizeEntry({ date, type: 'rate', product: p, amount: values[p] });
  const show = (message) => { setFlash(message); setTimeout(() => setFlash(''), 3000); };

  const setRate = (p) => {
    const entry = toEntry(p);
    const { errors } = checkEntry(entry);
    if (errors.length) return setFlash(errors[0].message);
    // One rate per product per day: change today's if there is one, otherwise add it.
    const existing = entries.find((e) => e.type === 'rate' && e.product === p && normalizeEntry(e).date === date);
    const done = existing ? updateDoc(doc(db, 'entries', existing.id), { amount: entry.amount }) : save(entry);
    done.catch((err) => setFlash(err.message));
    show(`${t(`product_${p}`)}: ${t('saved')}`);
  };

  // Morning: every filled box is saved; an empty box means that product is not sold today.
  const setAll = () => {
    const filled = Object.keys(PRODUCTS).filter((p) => String(values[p] ?? '').trim() !== '').map(toEntry);
    const bad = filled.map((e) => checkEntry(e).errors[0]).find(Boolean);
    if (bad) return setFlash(bad.message);
    if (!filled.length) return setFlash(t('oneRate'));
    for (const e of filled) save(e).catch((err) => setFlash(err.message));
    show(t('saved'));
  };

  const boxes = Object.keys(PRODUCTS).map((p) => (
        <div className="row" key={p}>
          <span className="rate-name">{t(`product_${p}`)} <small>{t(PRODUCTS[p].unit === 'packet' ? 'perPacket' : 'perKg')}</small></span>
          <input inputMode="numeric" value={values[p] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [p]: e.target.value }))} />
          {!first && <button type="button" disabled={String(values[p] ?? '') === String(current(p))} onClick={() => setRate(p)}>{t('set')}</button>}
        </div>
      ));

  return (
    <div className="card">
      <strong>{t('rateToday')}</strong>
      {boxes}
      {first && <button type="button" className="primary" onClick={setAll}>{t('saveRates')}</button>}
      {flash && <p className="ok">{flash}</p>}
    </div>
  );
}

const FIELDS = {
  sale: ['product', 'birds', 'packets', 'kg', 'amount', 'mode', 'customer'],
  delivery: ['product', 'birds', 'packets', 'kg', 'note'],
  death: ['birds', 'kg', 'note'],
  count: ['product', 'birds', 'packets', 'kg', 'note'],
  payout: ['label', 'amount'],
  other_income: ['label', 'amount'],
  credit_paid: ['customer', 'amount', 'mode'],
};
const blank = { product: 'chicken', birds: '', packets: '', kg: '', kgWhole: '', grams: '', amount: '', mode: 'cash', customer: '', label: '', note: '' };

// Sale weights are entered as kg and grams, the way they are read off the scale: 2 kg + 850 g = 2.85 kg.
function joinKg(whole, grams) {
  const w = String(whole).trim();
  const g = String(grams).trim();
  if (w === '' && g === '') return { kg: '' };
  if (w !== '' && !/^\d+$/.test(w)) return { kg: '', bad: true };
  if (g !== '' && !/^\d{1,3}$/.test(g)) return { kg: '', bad: true };
  return { kg: String((Number(w || 0) * 1000 + Number(g || 0)) / 1000) };
}

function EntryForm({ t, kinds, date, entries, ledger, rateOn, save }) {
  const [kind, setKind] = useState(kinds[0]);
  const [f, setF] = useState(blank);
  const [amountTouched, setAmountTouched] = useState(false);
  const [errors, setErrors] = useState([]);
  const [flash, setFlash] = useState('');
  const [confirm, setConfirm] = useState(null); // the entry waiting for "Save anyway", and why
  const set = (k, v) => { setConfirm(null); setF((old) => ({ ...old, [k]: v })); };

  const product = kind === 'death' ? 'chicken' : f.product;
  const live = PRODUCTS[product]?.live;
  const unit = PRODUCTS[product]?.unit;
  const splitKg = kind === 'sale' && unit === 'kg';
  const weight = splitKg ? joinKg(f.kgWhole, f.grams) : { kg: f.kg };
  const fields = FIELDS[kind].filter(
    (k) => !(k === 'birds' && !live) && !(k === 'packets' && unit !== 'packet') && !(k === 'kg' && unit === 'packet')
      && !(k === 'customer' && kind === 'sale' && f.mode !== 'credit')
  );

  // Type-or-pick lists, built from what has been entered before.
  const labelChoices = useMemo(() => commonValues(entries, 'label', { type: kind }), [entries, kind]);
  const customers = useMemo(() => {
    const names = new Set(ledger.creditBalances.map((c) => c.customer));
    for (const e of entries) if (e.customer) names.add(e.customer);
    return [...names].sort();
  }, [entries, ledger]);

  // Correct stock: the boxes start at what is on paper now, and Alex changes them to what he actually has.
  const paper = paperStock(ledger, date, product);
  useEffect(() => {
    if (kind === 'count') setF((old) => ({ ...old, birds: String(paper.birds), kg: String(paper.kg), packets: String(paper.packets) }));
  }, [kind, product, date, ledger]);
  const countDiff = kind === 'count'
    ? { birds: Number(f.birds || 0) - paper.birds, packets: Number(f.packets || 0) - paper.packets, kg: Math.round((Number(f.kg || 0) - paper.kg) * 1000) / 1000 }
    : null;

  const suggestion = kind === 'sale' ? suggestAmount(Number(unit === 'packet' ? f.packets : weight.kg), rateOn(date, product), unit) : null;
  useEffect(() => {
    if (kind === 'sale' && !amountTouched) set('amount', suggestion ?? '');
  }, [suggestion, kind, amountTouched]);

  const submit = (e) => {
    e.preventDefault();
    const raw = { date, type: kind };
    for (const k of FIELDS[kind]) raw[k] = fields.includes(k) ? f[k] : '';
    if (fields.includes('kg')) raw.kg = weight.kg;
    if (weight.bad) return setErrors([t('gramsBad')]);
    if (kind === 'death') raw.product = 'chicken';
    if (kind === 'sale' && f.mode !== 'credit') raw.customer = '';
    // A payout entered in the app needs a reason, so the owner sees what the money went on.
    // (Old ledger pages in data.csv have none, so this is checked here and not in ledger.js.)
    if (kind === 'payout' && !String(f.label).trim()) return setErrors([t('labelNeeded')]);
    const entry = normalizeEntry(raw);
    const check = checkEntry(entry, { rate: entry.product ? rateOn(date, entry.product) : null });
    if (check.errors.length) return setErrors(check.errors.map((x) => x.message));
    setErrors([]);
    // Unusual but possible (a very big sale, a price far from the day's rate): ask once before saving.
    const key = JSON.stringify(entry);
    const toConfirm = check.warnings.filter((w) => w.confirm);
    if (toConfirm.length && confirm?.key !== key) return setConfirm({ key, messages: toConfirm.map((w) => w.message) });
    setConfirm(null);
    // Not awaited: with no signal the entry is kept on the phone and sent later.
    save(entry).catch((err) => setErrors([err.message]));
    setF({ ...blank, product: f.product, mode: kind === 'credit_paid' ? 'cash' : f.mode === 'credit' ? 'cash' : f.mode });
    setAmountTouched(false);
    const notes = check.warnings.filter((w) => !w.confirm);
    setFlash(notes.length ? `${t('saved')}: ${notes.map((w) => w.message).join('; ')}` : t('saved'));
    setTimeout(() => setFlash(''), 4000);
  };

  return (
    <form className="card" onSubmit={submit}>
      {kinds.length > 1 && (
        <Chips value={kind} options={kinds} label={(k) => t(`type_${k}`)} onChange={(k) => { setKind(k); setErrors([]); setConfirm(null); }} />
      )}
      {fields.includes('product') && (
        <Chips value={f.product} options={Object.keys(PRODUCTS)} label={(p) => t(`product_${p}`)} onChange={(p) => set('product', p)} />
      )}
      {['birds', 'packets'].filter((k) => fields.includes(k)).map((k) =>
        // At the counter one customer takes 1, 2 or 3, so those are buttons; stock is a type-or-pick box.
        kind === 'sale' ? (
          <label key={k}>{t(k)}
            <div className="row">
              <Buttons123 value={f[k]} onPick={(n) => set(k, n)} />
              <NumberBox value={f[k]} onChange={(v) => set(k, v)} />
            </div>
          </label>
        ) : (
          <label key={k}>{t(k)}
            <NumberBox value={f[k]} onChange={(v) => set(k, v)} />
          </label>
        )
      )}
      {fields.includes('kg') && splitKg && (
        <div className="kg-split">
          <label>{t('kgWhole')}
            <div className="row">
              <Buttons123 value={f.kgWhole} onPick={(n) => set('kgWhole', n)} />
              <NumberBox value={f.kgWhole} onChange={(v) => set('kgWhole', v)} />
            </div>
          </label>
          <label>{t('grams')}
            <NumberBox value={f.grams} step={50} max={999} onChange={(v) => set('grams', v)} />
          </label>
          {weight.kg !== '' && <p className="weight">= {weight.kg} kg</p>}
        </div>
      )}
      {fields.includes('kg') && !splitKg && (
        <label>{t('kg')}
          <NumberBox decimal value={f.kg} onChange={(v) => set('kg', v)} />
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
      {kind === 'count' && (
        <p className="weight">{t('paperNow')}: {quantity(product, paper, t)}<br />{t('change')}: {changeText(product, countDiff, t)}</p>
      )}
      {fields.includes('note') && (
        <label>{t('note')}<input value={f.note} onChange={(e) => set('note', e.target.value)} /></label>
      )}
      {errors.length > 0 && <div className="error">{t('fixThese')}<ul>{errors.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {confirm && <div className="warn">{t('checkThis')}<ul>{confirm.messages.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {flash && <p className="ok">{flash}</p>}
      <button className="primary">{confirm ? t('saveAnyway') : t('save')}</button>
    </form>
  );
}

// A box to type in, with ▲ ▼ inside it on the right to step the number up or down.
// Drawn by the app because phone browsers do not show the built-in number arrows.
function NumberBox({ value, onChange, step = 1, max = Infinity, decimal = false }) {
  const bump = (dir) => {
    const n = Number(value);
    const base = String(value).trim() === '' || !Number.isFinite(n) ? (dir > 0 ? 0 : step) : n;
    const next = Math.min(max, Math.max(0, Math.round((base + dir * step) * 1000) / 1000));
    onChange(String(next));
  };
  return (
    <span className="numbox">
      <input inputMode={decimal ? 'decimal' : 'numeric'} value={value} onChange={(e) => onChange(e.target.value)} />
      <span className="arrows">
        <button type="button" tabIndex={-1} aria-label="up" onClick={() => bump(1)}>▲</button>
        <button type="button" tabIndex={-1} aria-label="down" onClick={() => bump(-1)}>▼</button>
      </span>
    </span>
  );
}

// What is on paper for a product right now: the day's closing figure, or the last day's if nothing is entered yet.
function paperStock(ledger, date, p) {
  const day = ledger.days.find((d) => d.date === date) ?? ledger.days.filter((d) => d.date < date).at(-1);
  return day ? day.products[p].close : { birds: 0, packets: 0, kg: 0 };
}

// "+1 bird, −0.65 kg", or "no change".
function changeText(p, d, t) {
  const sign = (n) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
  const parts = [];
  if (PRODUCTS[p].live && d.birds) parts.push(`${sign(d.birds)} ${t('birds')}`);
  if (PRODUCTS[p].unit === 'packet' && d.packets) parts.push(`${sign(d.packets)} ${t('packets')}`);
  if (PRODUCTS[p].unit === 'kg' && d.kg) parts.push(`${sign(d.kg)} kg`);
  return parts.length ? parts.join(', ') : t('noChange');
}

function Buttons123({ value, onPick }) {
  return [1, 2, 3].map((n) => (
    <button type="button" key={n} className={String(value) === String(n) ? 'chip on' : 'chip'} onClick={() => onPick(n)}>{n}</button>
  ));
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

function DayView({ t, lang, worker, date, entries, ledger }) {
  const [armed, setArmed] = useState(null);
  const day = ledger.days.find((d) => d.date === date);
  const todays = entries.filter((e) => normalizeEntry(e).date === date);
  const showRate = worker || SETTINGS.showRateToOwner;
  if (!day) return <p className="notice">{t('noEntries')}</p>;

  const whatsapp = () => window.open(`https://wa.me/?text=${encodeURIComponent(daySummary(day, t, { showRate: SETTINGS.showRateToOwner, lang }))}`, '_blank');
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
          if (!r.active) return null;
          const q = (o) => quantity(p, o, t);
          return (
            <div key={p} className="product">
              <h3>{t(`product_${p}`)}</h3>
              <dl>
                {(r.delivered.kg > 0 || r.delivered.packets > 0) && <><dt>{t('received')}</dt><dd>{q(r.delivered)}</dd></>}
                <dt>{t('sold')}</dt><dd>{q(r.sold)} = {rs(r.sold.amount)}</dd>
                {showRate && r.sold.ratePerKg && <><dt>{t('rate')}</dt><dd>{r.sold.ratePerKg}</dd></>}
                {r.died.birds > 0 && <><dt>{t('died')}</dt><dd>{r.died.birds}</dd></>}
                {r.changes.map((c, i) => (
                  <Fragment key={i}><dt>{t('stockChanged')}</dt><dd>{quantity(p, c.from, t)} → {quantity(p, c.to, t)} ({changeText(p, c.diff, t)})</dd></Fragment>
                ))}
                <dt>{t('left')}</dt>
                <dd>{!r.stockKnown ? <small>{t('notCounted')}</small>
                  : PRODUCTS[p].unit === 'kg' ? <>{q(r.close)} <small>({t('onPaper')})</small></> : q(r.close)}</dd>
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
              t(`type_${e.type}`), e.product && t(`product_${e.product}`), e.birds && `${e.birds}`, e.packets && `${e.packets} ${t('packets')}`,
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
  return (
    <>
      {ledger.creditBalances.length ? (
        <div className="card">
          <table>
            <thead><tr><th>{t('customer')}</th><th>{t('owes')}</th></tr></thead>
            <tbody>{ledger.creditBalances.map((c) => <tr key={c.customer}><td>{c.customer}</td><td>{rs(c.balance)}</td></tr>)}</tbody>
          </table>
        </div>
      ) : <p className="notice">{t('nobodyOwes')}</p>}
      {ledger.creditFromBefore.length > 0 && (
        <div className="card">
          <h3>{t('creditFromBefore')}</h3>
          <table>
            <tbody>{ledger.creditFromBefore.map((c) => <tr key={c.customer}><td>{c.customer}</td><td>{rs(c.amount)}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Import({ t, entries }) {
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
        const { id, order, ...data } = e;
        batch.set(doc(collection(db, 'entries')), { ...data, createdAt: serverTimestamp(), source: 'csv' });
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
