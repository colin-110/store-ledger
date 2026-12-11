// Settings: put every figure right in one place, for starting fresh or after days not entered.
// Opening cash for the day, stock as it really is, credit from before the app, the day's rates,
// the products sold (add, rename, hide), the shop settings (saved in the database, so they apply on every phone)
// and the CSV import. A short list: tapping a row opens that one and closes the others.
import { useEffect, useState } from 'react';
import { checkEntry, EDITABLE_SETTINGS, normalizeEntry } from '../core/ledger.js';
import { useStore } from './StoreContext.js';
import EntryForm from './EntryForm.jsx';
import RateBox from './RateBox.jsx';
import Products from './Products.jsx';
import Import from './Import.jsx';

export default function Settings(props) {
  const { t, date, entries, rateOn, save, settings } = props;
  return (
    <div className="sections">
      <Section title={t('openingCash')}><OpeningCash t={t} date={date} entries={entries} save={save} /></Section>
      <Section title={t('type_count')}><EntryForm {...props} kinds={['count']} help={t('stockHelp')} /></Section>
      <Section title={t('type_credit_old')}><EntryForm {...props} kinds={['credit_old']} help={t('oldCreditHelp')} /></Section>
      <Section title={t('rateToday')}><RateBox t={t} date={date} entries={entries} rateOn={rateOn} save={save} settings={settings} first={false} bare /></Section>
      <Section title={t('products')}><Products t={t} entries={entries} /></Section>
      <Section title={t('shopSettings')}><ShopSettings t={t} settings={settings} /></Section>
      <Section title={t('tab_import')}><Import t={t} entries={entries} settings={settings} /></Section>
    </div>
  );
}

// One row of the list. Rows share a name, so the browser keeps only one of them open.
function Section({ title, children }) {
  return (
    <details name="settings" className="card section">
      <summary><strong>{title}</strong></summary>
      {children}
    </details>
  );
}

// The cash in the drawer when the chosen day started. One per day: changing it updates that day's figure.
function OpeningCash({ t, date, entries, save }) {
  const store = useStore();
  const existing = entries.find((e) => e.type === 'opening' && !e.product && normalizeEntry(e).date === date);
  const [value, setValue] = useState('');
  const [message, setMessage] = useState(null);
  useEffect(() => setValue(existing ? String(existing.amount) : ''), [date, existing?.id, existing?.amount]);

  const submit = (ev) => {
    ev.preventDefault();
    const entry = normalizeEntry({ date, type: 'opening', amount: value });
    const { errors } = checkEntry(entry);
    if (errors.length) return setMessage({ bad: true, text: errors[0].message });
    const done = existing ? store.updateEntry(existing.id, { amount: entry.amount }) : save(entry);
    done.catch((err) => setMessage({ bad: true, text: err.message }));
    setMessage({ text: t('saved') });
  };

  return (
    <form className="card" onSubmit={submit}>
      <small>{t('openingCashHelp')}</small>
      <label>{t('amountOut')}<input inputMode="numeric" value={value} onChange={(e) => { setMessage(null); setValue(e.target.value); }} /></label>
      {message && <p className={message.bad ? 'error' : 'ok'}>{message.text}</p>}
      <button className="primary">{t('save')}</button>
    </form>
  );
}

// Shop name, whether the owner sees ₹/kg, and when the app asks "Save anyway?".
// The price gap is shown as a percentage of the day's rate (60 %) and saved as a fraction (0.6).
function ShopSettings({ t, settings }) {
  const store = useStore();
  const fromSettings = () => ({
    shopName: settings.shopName,
    showRateToOwner: settings.showRateToOwner,
    maxBirdsPerSale: String(settings.maxBirdsPerSale),
    maxKgPerSale: String(settings.maxKgPerSale),
    rateWarnLow: String(Math.round(settings.rateWarnLow * 100)),
    rateWarnHigh: String(Math.round(settings.rateWarnHigh * 100)),
    upiId: settings.upiId,
  });
  const [f, setF] = useState(fromSettings);
  const [message, setMessage] = useState(null);
  useEffect(() => setF(fromSettings()), [settings]);
  const set = (k, v) => { setMessage(null); setF((old) => ({ ...old, [k]: v })); };

  const labels = { shopName: t('shopNameLabel'), maxBirdsPerSale: t('maxBirds'), maxKgPerSale: t('maxKg'), rateWarnLow: t('rateLow'), rateWarnHigh: t('rateHigh'), upiId: t('upiLabel') };
  const submit = (ev) => {
    ev.preventDefault();
    const num = (v) => (String(v).trim() === '' ? NaN : Number(v));
    const fields = {
      shopName: f.shopName.trim(),
      showRateToOwner: f.showRateToOwner,
      maxBirdsPerSale: num(f.maxBirdsPerSale),
      maxKgPerSale: num(f.maxKgPerSale),
      rateWarnLow: num(f.rateWarnLow) / 100,
      rateWarnHigh: num(f.rateWarnHigh) / 100,
      upiId: f.upiId.trim(),
    };
    const bad = Object.keys(fields).filter((k) => !EDITABLE_SETTINGS[k](fields[k]));
    if (bad.length) return setMessage({ bad: true, list: bad.map((k) => labels[k]) });
    store.saveSettings(fields).catch((err) => setMessage({ bad: true, list: [err.message] }));
    setMessage({ text: t('saved') });
  };

  return (
    <form className="card" onSubmit={submit}>
      <label>{labels.shopName}<input value={f.shopName} onChange={(e) => set('shopName', e.target.value)} /></label>
      <label>{labels.upiId}<input value={f.upiId} autoCapitalize="none" autoCorrect="off" onChange={(e) => set('upiId', e.target.value)} /></label>
      <label className="check"><input type="checkbox" checked={f.showRateToOwner} onChange={(e) => set('showRateToOwner', e.target.checked)} /> {t('ownerSeesRate')}</label>
      <strong>{t('warnLimits')}</strong>
      <label>{labels.maxBirdsPerSale}<input inputMode="numeric" value={f.maxBirdsPerSale} onChange={(e) => set('maxBirdsPerSale', e.target.value)} /></label>
      <label>{labels.maxKgPerSale}<input inputMode="decimal" value={f.maxKgPerSale} onChange={(e) => set('maxKgPerSale', e.target.value)} /></label>
      <label>{labels.rateWarnLow}<input inputMode="numeric" value={f.rateWarnLow} onChange={(e) => set('rateWarnLow', e.target.value)} /></label>
      <label>{labels.rateWarnHigh}<input inputMode="numeric" value={f.rateWarnHigh} onChange={(e) => set('rateWarnHigh', e.target.value)} /></label>
      {message?.list && <div className="error">{t('settingsBad')}<ul>{message.list.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {message?.text && <p className="ok">{message.text}</p>}
      <button className="primary">{t('save')}</button>
    </form>
  );
}
