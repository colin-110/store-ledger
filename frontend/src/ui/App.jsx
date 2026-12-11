// The page: header, language switch, live entries from the store, and the tabs.
// Screens live in their own files; all arithmetic is in src/core; all reading and writing goes through src/data/store.js.
import { useEffect, useMemo, useState } from 'react';
import { computeLedger, mergeSettings, normalizeEntry, rateLookup } from '../core/ledger.js';
import { todayIso } from '../core/format.js';
import { forSaving, store as defaultStore, withOrder } from '../data/store.js';
import { makeT } from './i18n.js';
import { StoreContext, useStore } from './StoreContext.js';
import DayStrip from './DayStrip.jsx';
import RateBox from './RateBox.jsx';
import EntryForm from './EntryForm.jsx';
import DayView from './DayView.jsx';
import History from './History.jsx';
import Credit from './Credit.jsx';
import Import from './Import.jsx';
import Settings from './Settings.jsx';

// The address decides the screens: /alex = Alex's entry screens, anything else = the owner's read-only view.
const isWorkerPath = (path) => /^\/alex\/?$/.test(path);

function useLang() {
  const [lang, setLang] = useState(() => localStorage.getItem('lang') || 'ml');
  useEffect(() => localStorage.setItem('lang', lang), [lang]);
  return [lang, setLang];
}

// store and worker can be passed in by tests; the site uses the real store and the address.
export default function App({ store = defaultStore, worker = isWorkerPath(window.location.pathname) }) {
  const [lang, setLang] = useLang();
  const t = makeT(lang);
  return (
    <StoreContext.Provider value={store}>
      <div className="app">
        <header>
          <strong>{t('appName')}</strong>
          <button className="ghost" onClick={() => setLang(lang === 'ml' ? 'en' : 'ml')}>{t('language')}</button>
        </header>
        {store.configured ? <Main t={t} lang={lang} worker={worker} /> : <p className="notice">{t('notConfigured')}</p>}
      </div>
    </StoreContext.Provider>
  );
}

function Main({ t, lang, worker }) {
  const store = useStore();
  const [entries, setEntries] = useState(null);
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => store.subscribe((list) => setEntries(list.map(withOrder)), setError), [store]);
  // Settings that cannot be read (for example rules not yet published) fall back to the defaults:
  // the shop keeps working, and saving them shows the error on the Settings screen.
  useEffect(() => store.subscribeSettings(setSaved, () => setSaved((s) => s ?? {})), [store]);
  const settings = useMemo(() => mergeSettings(saved), [saved]);
  if (error) return <p className="notice error">{error}</p>;
  if (!entries || !saved) return <p className="notice">{t('loading')}</p>;
  return <Shop lang={lang} worker={worker} entries={entries} settings={settings} />;
}

function Shop({ lang, worker, entries, settings }) {
  // Labels that know the products, including the ones Alex added and his renames.
  const t = useMemo(() => makeT(lang, settings.products), [lang, settings.products]);
  const store = useStore();
  const tabs = worker ? ['sale', 'stock', 'money', 'today', 'credit', 'history', 'settings', 'import'] : ['today', 'history', 'credit'];
  const [tab, setTab] = useState(tabs[0]);
  const [date, setDate] = useState(todayIso());
  const ledger = useMemo(() => computeLedger(entries, settings), [entries, settings]);
  const rateOn = useMemo(() => rateLookup(entries, settings), [entries, settings]);
  const save = (entry) => store.addEntry(forSaving(entry, 'app'));
  const formProps = { t, date, entries, ledger, rateOn, save, settings };
  // Prices change daily: on Alex's screens, the first thing each morning is today's rates.
  // Nothing else is shown until they are saved. The owner's screens never ask.
  const today = todayIso();
  const ratesSetToday = entries.some((e) => e.type === 'rate' && normalizeEntry(e).date === today);
  if (worker && !ratesSetToday) return <RateBox t={t} date={today} entries={entries} rateOn={rateOn} save={save} settings={settings} first />;

  return (
    <>
      <nav>
        {tabs.map((k) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t(`tab_${k}`)}</button>
        ))}
      </nav>
      {['sale', 'stock', 'money', 'today', 'settings'].includes(tab) && (
        <label className="date">{t('date')}<input type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value || todayIso())} /></label>
      )}
      {['sale', 'stock', 'money'].includes(tab) && <DayStrip t={t} date={date} ledger={ledger} rateOn={rateOn} />}
      {tab === 'sale' && <EntryForm {...formProps} kinds={['sale']} />}
      {/* Rates are set in the morning; later changes are rare, so they are folded away below the sale form. */}
      {tab === 'sale' && <RateBox t={t} date={date} entries={entries} rateOn={rateOn} save={save} settings={settings} first={false} folded />}
      {tab === 'stock' && <EntryForm {...formProps} kinds={['delivery', 'death', 'count']} />}
      {tab === 'money' && <EntryForm {...formProps} kinds={['payout', 'other_income', 'credit_paid']} />}
      {tab === 'today' && <DayView t={t} lang={lang} worker={worker} date={date} entries={entries} ledger={ledger} settings={settings} />}
      {tab === 'history' && <History t={t} ledger={ledger} open={(d) => { setDate(d); setTab('today'); }} />}
      {tab === 'credit' && <Credit t={t} ledger={ledger} />}
      {tab === 'settings' && <Settings {...formProps} />}
      {tab === 'import' && <Import t={t} entries={entries} settings={settings} />}
    </>
  );
}
