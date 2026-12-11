import { useEffect, useRef, useState } from 'react';
import { checkEntry, normalizeEntry } from '../core/ledger.js';
import { productIds } from '../core/products.js';
import { useStore } from './StoreContext.js';

// The day's rate per product, filled in with the last rate set. Before the day's first sale (first = true)
// Alex saves all of them with one button; after that each one can be changed on its own,
// in a closed fold (folded = true) that opens when tapped.
export default function RateBox({ t, date, entries, rateOn, save, settings, first, folded = false, bare = false }) {
  const ids = productIds(t.products); // hidden products are not sold, so they need no rate
  const store = useStore();
  const current = (p) => rateOn(date, p) ?? '';
  const [values, setValues] = useState({});
  const [flash, setFlash] = useState('');
  // Refill the boxes from the saved rates when a day opens or an entry arrives, but keep a box
  // Alex has typed in: an entry syncing in while he types must not wipe his number.
  const filledFrom = useRef({});
  useEffect(() => {
    const before = filledFrom.current;
    const now = Object.fromEntries(ids.map((p) => [p, current(p)]));
    filledFrom.current = { date, rates: now };
    const typedIn = (v, p) => before.date === date && String(v[p] ?? '') !== String(before.rates[p] ?? '');
    setValues((v) => Object.fromEntries(ids.map((p) => [p, typedIn(v, p) ? v[p] : now[p]])));
  }, [date, rateOn, ids.join()]);

  const toEntry = (p) => normalizeEntry({ date, type: 'rate', product: p, amount: values[p] });
  const show = (message) => { setFlash(message); setTimeout(() => setFlash(''), 3000); };

  const setRate = (p) => {
    const entry = toEntry(p);
    const { errors } = checkEntry(entry, { settings });
    if (errors.length) return setFlash(errors[0].message);
    // One rate per product per day: change today's if there is one, otherwise add it.
    const existing = entries.find((e) => e.type === 'rate' && e.product === p && normalizeEntry(e).date === date);
    const done = existing ? store.updateEntry(existing.id, { amount: entry.amount }) : save(entry);
    done.catch((err) => setFlash(err.message));
    show(`${t(`product_${p}`)}: ${t('saved')}`);
  };

  // Morning: every filled box is saved; an empty box means that product is not sold today.
  const setAll = () => {
    const filled = ids.filter((p) => String(values[p] ?? '').trim() !== '').map(toEntry);
    const bad = filled.map((e) => checkEntry(e, { settings }).errors[0]).find(Boolean);
    if (bad) return setFlash(bad.message);
    if (!filled.length) return setFlash(t('oneRate'));
    for (const e of filled) save(e).catch((err) => setFlash(err.message));
    show(t('saved'));
  };

  const boxes = ids.map((p) => (
        <div className="row" key={p}>
          <span className="rate-name">{t(`product_${p}`)} <small>{t(`per_${p}`)}</small></span>
          <input inputMode="numeric" value={values[p] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [p]: e.target.value }))} />
          {!first && <button type="button" disabled={String(values[p] ?? '') === String(current(p))} onClick={() => setRate(p)}>{t('set')}</button>}
        </div>
      ));

  if (folded) {
    return (
      <details className="card rates">
        <summary><strong>{t('rateToday')}</strong></summary>
        {boxes}
        {flash && <p className="ok">{flash}</p>}
      </details>
    );
  }

  return (
    <div className="card">
      {!bare && <strong>{t('rateToday')}</strong>}
      {boxes}
      {first && <button type="button" className="primary" onClick={setAll}>{t('saveRates')}</button>}
      {flash && <p className="ok">{flash}</p>}
    </div>
  );
}
