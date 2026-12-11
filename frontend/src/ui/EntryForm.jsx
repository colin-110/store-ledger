// The Sale, Stock and Money forms. Each kind of entry shows only the boxes it needs.
// The same form fixes an entry already saved (editing = that entry): it opens filled in, and Save changes it.
import { useEffect, useMemo, useState } from 'react';
import { checkEntry, commonValues, normalizeEntry, stockOn, suggestAmount } from '../core/ledger.js';
import { productIds } from '../core/products.js';
import { changeText, joinKg, quantity, rupees } from '../core/format.js';
import { nameKey } from '../core/credit.js';
import { Buttons123, Chips, NumberBox } from './controls.jsx';

const FIELDS = {
  sale: ['product', 'birds', 'packets', 'kg', 'amount', 'mode', 'customer'],
  delivery: ['product', 'birds', 'packets', 'kg', 'note'],
  death: ['birds', 'kg', 'note'],
  count: ['product', 'birds', 'packets', 'kg', 'note'],
  payout: ['label', 'amount'],
  other_income: ['label', 'amount'],
  credit_paid: ['customer', 'amount', 'mode'],
  credit_old: ['customer', 'amount'],
};
const blank = { product: 'chicken', birds: '', packets: '', kg: '', kgWhole: '', grams: '', amount: '', mode: 'cash', customer: '', label: '', note: '' };

// The kinds of entry that come from these forms, so they can be fixed with them too.
export const editable = (type) => Object.hasOwn(FIELDS, type);
// What a fixed entry changes: every detail, never its kind or day.
export const DETAILS = ['product', 'birds', 'packets', 'kg', 'amount', 'mode', 'customer', 'label', 'note'];

// The boxes, filled in from a saved entry. A sale's kg is split back into kg and grams.
function fromEntry(raw) {
  const e = normalizeEntry(raw);
  const text = (v) => (v === null ? '' : String(v));
  const grams = e.kg === null ? '' : Math.round((e.kg - Math.floor(e.kg)) * 1000);
  return {
    ...blank, product: e.product ?? blank.product, birds: text(e.birds), packets: text(e.packets), kg: text(e.kg),
    kgWhole: e.kg === null ? '' : String(Math.floor(e.kg)), grams: grams ? String(grams) : '', amount: text(e.amount),
    mode: e.mode ?? blank.mode, customer: e.customer ?? '', label: e.label ?? '', note: e.note ?? '',
  };
}

export default function EntryForm({ t, kinds, date, entries, ledger, rateOn, save, settings, customers = [], title, help, editing, onSave, onCancel, children }) {
  const [kind, setKind] = useState(editing ? editing.type : kinds[0]);
  const [f, setF] = useState(() => (editing ? fromEntry(editing) : blank));
  const [amountTouched, setAmountTouched] = useState(Boolean(editing)); // keep the amount Alex had saved
  const [errors, setErrors] = useState([]);
  const [flash, setFlash] = useState('');
  const [confirm, setConfirm] = useState(null); // the entry waiting for "Save anyway", and why
  const set = (k, v) => { setConfirm(null); setF((old) => ({ ...old, [k]: v })); };

  const product = kind === 'death' ? 'chicken' : f.product;
  const products = t.products;
  // Counted products name their own pieces: "Packets" for masala, "Eggs" for eggs.
  const countLabel = (k) => (k === 'packets' ? t(`count_${product}`) : t(k));
  const live = products[product]?.live;
  const unit = products[product]?.unit;
  const splitKg = kind === 'sale' && unit === 'kg';
  const weight = splitKg ? joinKg(f.kgWhole, f.grams) : { kg: f.kg };
  const fields = FIELDS[kind].filter(
    (k) => !(k === 'birds' && !live) && !(k === 'packets' && unit !== 'packet') && !(k === 'kg' && unit === 'packet')
      && !(k === 'customer' && kind === 'sale' && f.mode !== 'credit')
  );

  // Type-or-pick lists, built from what has been entered before.
  const labelChoices = useMemo(() => commonValues(entries, 'label', { type: kind }), [entries, kind]);
  const customerNames = useMemo(() => {
    const names = new Set(ledger.creditBalances.map((c) => c.customer));
    for (const e of entries) if (e.customer) names.add(e.customer);
    // Customers saved with a phone number (Credit list, or synced from contacts) are offered too.
    for (const c of customers) if (![...names].some((n) => nameKey(n) === nameKey(c.name))) names.add(c.name);
    return [...names].sort();
  }, [entries, ledger, customers]);

  // Correct stock: the boxes start at what is on paper now, and Alex changes them to what he actually has.
  const paper = stockOn(ledger, date, product);
  useEffect(() => {
    if (kind === 'count' && !editing) setF((old) => ({ ...old, birds: String(paper.birds), kg: String(paper.kg), packets: String(paper.packets) }));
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
    const check = checkEntry(entry, { rate: entry.product ? rateOn(date, entry.product) : null, settings });
    if (check.errors.length) return setErrors(check.errors.map((x) => x.message));
    setErrors([]);
    // Unusual but possible (a very big sale, a price far from the day's rate): ask once before saving.
    const key = JSON.stringify(entry);
    const toConfirm = check.warnings.filter((w) => w.confirm);
    if (toConfirm.length && confirm?.key !== key) return setConfirm({ key, messages: toConfirm.map((w) => w.message) });
    setConfirm(null);
    if (editing) {
      onSave(Object.fromEntries(DETAILS.map((k) => [k, entry[k]])));
      return;
    }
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
      {title && <strong>{title}</strong>}
      {help && <small>{help}</small>}
      {kinds.length > 1 && (
        <Chips value={kind} options={kinds} label={(k) => t(`type_${k}`)} onChange={(k) => { setKind(k); setErrors([]); setConfirm(null); }} />
      )}
      {fields.includes('product') && (
        <Chips value={f.product} options={productIds(products)} label={(p) => t(`product_${p}`)} onChange={(p) => set('product', p)} />
      )}
      {['birds', 'packets'].filter((k) => fields.includes(k)).map((k) =>
        // At the counter one customer takes 1, 2 or 3, so those are buttons; stock is a type-or-pick box.
        // htmlFor ties the label to the box, so tapping the word does not press the "1" button inside it.
        kind === 'sale' ? (
          <label key={k} htmlFor={`sale-${k}`}>{countLabel(k)}
            <div className="row">
              <Buttons123 value={f[k]} onPick={(n) => set(k, n)} />
              <NumberBox id={`sale-${k}`} value={f[k]} onChange={(v) => set(k, v)} />
            </div>
          </label>
        ) : (
          <label key={k}>{countLabel(k)}
            <NumberBox value={f[k]} onChange={(v) => set(k, v)} />
          </label>
        )
      )}
      {fields.includes('kg') && splitKg && (
        <div className="kg-split">
          <label htmlFor="sale-kgWhole">{t('kgWhole')}
            <div className="row">
              <Buttons123 value={f.kgWhole} onPick={(n) => set('kgWhole', n)} />
              <NumberBox id="sale-kgWhole" value={f.kgWhole} onChange={(v) => set('kgWhole', v)} />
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
          <datalist id="customer-list">{customerNames.map((v) => <option key={v} value={v} />)}</datalist>
        </label>
      )}
      {fields.includes('amount') && (
        <label>{kind === 'sale' || kind === 'credit_paid' ? t('amount') : kind === 'credit_old' ? t('amountOwed') : t('amountOut')}
          {suggestion !== null && <small> ({t('suggested')} {rupees(suggestion)})</small>}
          <input inputMode="numeric" value={f.amount} onChange={(e) => { setAmountTouched(true); set('amount', e.target.value); }} />
        </label>
      )}
      {kind === 'count' && !editing && (
        <p className="weight">{t('paperNow')}: {quantity(product, paper, t)}<br />{t('change')}: {changeText(product, countDiff, t)}</p>
      )}
      {fields.includes('note') && (
        <label>{t('note')}<input value={f.note} onChange={(e) => set('note', e.target.value)} /></label>
      )}
      {errors.length > 0 && <div className="error">{t('fixThese')}<ul>{errors.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {confirm && <div className="warn">{t('checkThis')}<ul>{confirm.messages.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {flash && <p className="ok">{flash}</p>}
      <button className="primary">{confirm ? t('saveAnyway') : t('save')}</button>
      {editing && <div className="row"><button type="button" onClick={onCancel}>{t('cancel')}</button>{children}</div>}
    </form>
  );
}
