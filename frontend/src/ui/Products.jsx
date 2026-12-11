// Settings → Products: add a product (eggs, …), rename one, hide one that is not sold now,
// or change how it is counted while it has no entries yet. Saved with the shop settings.
import { useState } from 'react';
import { MAX_PRODUCTS, newProductId } from '../core/products.js';
import { LANGS } from './i18n.js';
import { useStore } from './StoreContext.js';

const NAME_MAX = 40;
const blank = { ml: '', en: '', unit: 'kg', unitMl: '', unitEn: '', hidden: false };

// A product as the form shows it, and back again as it is saved.
// A built-in product with no new names shows its usual names from i18n.js.
const builtinName = (id, lang) => LANGS[lang][`product_${id}`] ?? '';
const toForm = (p, id) => ({
  ml: p.names?.ml ?? (p.builtin ? builtinName(id, 'ml') : ''),
  en: p.names?.en ?? (p.builtin ? builtinName(id, 'en') : ''),
  unit: p.unit,
  unitMl: p.unitNames?.ml ?? '',
  unitEn: p.unitNames?.en ?? '',
  hidden: p.hidden,
});
function toSaved(p) {
  const out = { unit: p.unit, hidden: p.hidden, order: p.order };
  if (p.names) Object.assign(out, { en: p.names.en, ml: p.names.ml });
  if (p.unitNames) Object.assign(out, { unitEn: p.unitNames.en, unitMl: p.unitNames.ml });
  return out;
}
// Every product in its saved form, so the whole list is always sent (works with Firestore and the REST API alike).
const savedList = (products) => Object.fromEntries(Object.entries(products).map(([id, p]) => [id, toSaved(p)]));

function check(f, t) {
  const bad = [];
  if (!f.ml.trim() && !f.en.trim()) bad.push(t('productNameNeeded'));
  if ([f.ml, f.en, f.unitMl, f.unitEn].some((v) => v.length > NAME_MAX)) bad.push(t('nameTooLong'));
  return bad;
}
function fromForm(f, base) {
  const names = f.ml.trim() || f.en.trim() ? { ml: f.ml.trim() || f.en.trim(), en: f.en.trim() || f.ml.trim() } : null;
  const unitNames = f.unit === 'packet' && (f.unitMl.trim() || f.unitEn.trim())
    ? { ml: f.unitMl.trim() || f.unitEn.trim(), en: f.unitEn.trim() || f.unitMl.trim() } : null;
  return { ...base, unit: f.unit, hidden: f.hidden, names, unitNames };
}

export default function Products({ t, entries }) {
  const store = useStore();
  const products = t.products;
  const [editing, setEditing] = useState(null); // product id, or 'new'
  const [f, setF] = useState(blank);
  const [message, setMessage] = useState(null);
  const used = (id) => entries.some((e) => e.product === id);
  const set = (k, v) => { setMessage(null); setF((old) => ({ ...old, [k]: v })); };

  const open = (id) => {
    setMessage(null);
    setEditing(id);
    setF(id === 'new' ? blank : toForm(products[id], id));
  };

  const submit = (ev) => {
    ev.preventDefault();
    const isNew = editing === 'new';
    const bad = check(f, t);
    if (isNew && Object.keys(products).length >= MAX_PRODUCTS) bad.push(t('tooManyProducts'));
    if (bad.length) return setMessage({ bad: true, list: bad });
    const all = savedList(products);
    if (isNew) {
      const id = newProductId(f.en || f.ml, products);
      const order = Math.max(0, ...Object.values(products).map((p) => p.order)) + 1;
      all[id] = toSaved(fromForm(f, { live: false, builtin: false, order }));
    } else {
      const p = products[editing];
      // Built-in names come from i18n.js; keep them unless he typed a new one.
      const keepBuiltinNames = p.builtin && !p.names && f.ml.trim() === builtinName(editing, 'ml') && f.en.trim() === builtinName(editing, 'en');
      const next = fromForm({ ...f, unit: p.live || used(editing) ? p.unit : f.unit }, p);
      if (keepBuiltinNames) next.names = null;
      all[editing] = toSaved(next);
    }
    store.saveSettings({ products: all }).catch((err) => setMessage({ bad: true, list: [err.message] }));
    setEditing(null);
    setMessage({ text: t('saved') });
  };

  const form = (id) => {
    const p = id === 'new' ? null : products[id];
    const unitLocked = p && (p.live || used(id));
    return (
      <form className="product-form" onSubmit={submit}>
        <label>{t('nameMl')}<input value={f.ml} onChange={(e) => set('ml', e.target.value)} /></label>
        <label>{t('nameEn')}<input value={f.en} onChange={(e) => set('en', e.target.value)} /></label>
        {unitLocked ? <small>{p.live ? t('unitChicken') : t('unitLocked')}</small> : (
          <div className="row" role="radiogroup" aria-label={t('howSold')}>
            {['kg', 'packet'].map((u) => (
              <button type="button" key={u} role="radio" aria-checked={f.unit === u} className={f.unit === u ? 'chip on' : 'chip'} onClick={() => set('unit', u)}>
                {t(u === 'kg' ? 'byWeight' : 'byCount')}
              </button>
            ))}
          </div>
        )}
        {f.unit === 'packet' && (
          <>
            <label>{t('unitNameMl')}<input value={f.unitMl} onChange={(e) => set('unitMl', e.target.value)} /></label>
            <label>{t('unitNameEn')}<input value={f.unitEn} onChange={(e) => set('unitEn', e.target.value)} /></label>
          </>
        )}
        {id !== 'new' && (
          <label className="check"><input type="checkbox" checked={f.hidden} onChange={(e) => set('hidden', e.target.checked)} /> {t('hideProduct')}</label>
        )}
        {message?.list && <div className="error">{t('settingsBad')}<ul>{message.list.map((x) => <li key={x}>{x}</li>)}</ul></div>}
        <div className="row">
          <button className="primary">{id === 'new' ? t('add') : t('save')}</button>
          <button type="button" className="ghost" onClick={() => { setEditing(null); setMessage(null); }}>{t('cancel')}</button>
        </div>
      </form>
    );
  };

  return (
    <div className="card">
      <strong>{t('products')}</strong>
      <ul className="products">
        {Object.keys(products).map((id) => (
          <li key={id}>
            <div className="row">
              <span>
                {t(`product_${id}`)} <small>{t(`per_${id}`)}{products[id].hidden ? ` · ${t('hiddenTag')}` : ''}</small>
              </span>
              {editing !== id && <button type="button" className="ghost" onClick={() => open(id)} aria-label={`${t('edit')} ${t(`product_${id}`)}`}>{t('edit')}</button>}
            </div>
            {editing === id && form(id)}
          </li>
        ))}
      </ul>
      {editing === 'new' ? form('new') : <button type="button" onClick={() => open('new')}>{t('addProduct')}</button>}
      {message?.text && <p className="ok">{message.text}</p>}
    </div>
  );
}
