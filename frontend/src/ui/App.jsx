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
import Settings from './Settings.jsx';
import ExcelDownload from './ExcelDownload.jsx';
import MonthView from './MonthView.jsx';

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
  // Four tabs that fit the phone, each holding what belongs with it: who owes is under Money,
  // earlier days are under Day. Settings (rarely needed) is the ⚙ in the header.
  const tabs = worker ? ['sale', 'stock', 'money', 'today'] : ['today', 'month', 'credit'];
  const [tab, setTab] = useState(tabs[0]);
  return (
    <StoreContext.Provider value={store}>
      <div className="app">
        <header>
          <strong>{t('appName')}</strong>
          <span className="row">
            <button className="ghost" onClick={() => setLang(lang === 'ml' ? 'en' : 'ml')}>{t('language')}</button>
            {worker && store.configured && (
              <button className={`ghost gear${tab === 'settings' ? ' on' : ''}`} aria-label={t('tab_settings')} title={t('tab_settings')} onClick={() => setTab('settings')}>⚙</button>
            )}
          </span>
        </header>
        {store.configured ? <Main t={t} lang={lang} worker={worker} tabs={tabs} tab={tab} setTab={setTab} /> : <p className="notice">{t('notConfigured')}</p>}
      </div>
    </StoreContext.Provider>
  );
}

function Main({ t, lang, worker, ...nav }) {
  const store = useStore();
  const [entries, setEntries] = useState(null);
  const [saved, setSaved] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [error, setError] = useState(null);
  useEffect(() => store.subscribe((list) => setEntries(list.map(withOrder)), setError), [store]);
  // Settings that cannot be read (for example rules not yet published) fall back to the defaults:
  // the shop keeps working, and saving them shows the error on the Settings screen.
  useEffect(() => store.subscribeSettings(setSaved, () => setSaved((s) => s ?? {})), [store]);
  // Customers' phone numbers: if they cannot be read, the Credit list simply shows no numbers.
  useEffect(() => store.subscribeCustomers(setCustomers, () => {}), [store]);
  const settings = useMemo(() => mergeSettings(saved), [saved]);
  if (error) return <p className="notice error">{error}</p>;
  if (!entries || !saved) return <p className="notice">{t('loading')}</p>;
  return <Shop lang={lang} worker={worker} entries={entries} settings={settings} customers={customers} {...nav} />;
}

function Shop({ lang, worker, entries, settings, customers, tabs, tab, setTab }) {
  // Labels that know the products, including the ones Alex added and his renames.
  const t = useMemo(() => makeT(lang, settings.products), [lang, settings.products]);
  const store = useStore();
  const [date, setDate] = useState(todayIso());
  const ledger = useMemo(() => computeLedger(entries, settings), [entries, settings]);
  const rateOn = useMemo(() => rateLookup(entries, settings), [entries, settings]);
  const save = (entry) => store.addEntry(forSaving(entry, 'app'));
  const formProps = { t, date, entries, ledger, rateOn, save, settings, customers };
  // Prices change daily: on Alex's screens, the first thing each morning is today's rates.
  // Nothing else is shown until they are saved. The owner's screens never ask.
  const today = todayIso();
  const ratesSetToday = entries.some((e) => e.type === 'rate' && normalizeEntry(e).date === today);
  if (worker && !ratesSetToday) return <RateBox t={t} date={today} entries={entries} rateOn={rateOn} save={save} settings={settings} first />;

  return (
    <>
      <nav style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}>
        {tabs.map((k) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t(`tab_${k}`)}</button>
        ))}
      </nav>
      {tab === 'settings' && <h2 className="page-title">{t('tab_settings')}</h2>}
      {['sale', 'stock', 'money', 'today', 'settings'].includes(tab) && (
        <label className="date">{t('date')}<input type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value || todayIso())} /></label>
      )}
      {['sale', 'stock', 'money'].includes(tab) && <DayStrip t={t} date={date} ledger={ledger} rateOn={rateOn} />}
      {tab === 'sale' && <EntryForm {...formProps} kinds={['sale']} />}
      {/* Rates are set in the morning; later changes are rare, so they are folded away below the sale form. */}
      {tab === 'sale' && <RateBox t={t} date={date} entries={entries} rateOn={rateOn} save={save} settings={settings} first={false} folded />}
      {tab === 'stock' && <EntryForm {...formProps} kinds={['delivery', 'death', 'count']} />}
      {tab === 'money' && <EntryForm {...formProps} kinds={['payout', 'other_income', 'credit_paid']} />}
      {(tab === 'money' || tab === 'credit') && <Credit t={t} ledger={ledger} entries={entries} customers={customers} worker={worker} settings={settings} />}
      {tab === 'today' && <DayView {...formProps} lang={lang} worker={worker} />}
      {tab === 'today' && <ExcelDownload t={t} date={date} ledger={ledger} entries={entries} settings={settings} />}
      {tab === 'month' && (
        <MonthView t={t} date={date} ledger={ledger} entries={entries} settings={settings}
          openDay={(d) => { setDate(d); setTab('today'); window.scrollTo?.(0, 0); }} />
      )}
      {tab === 'today' && ledger.days.length > 0 && (
        <details className="card">
          <summary><strong>{t('tab_history')}</strong></summary>
          <History t={t} ledger={ledger} open={(d) => { setDate(d); window.scrollTo?.(0, 0); }} />
        </details>
      )}
      {tab === 'settings' && <Settings {...formProps} />}
    </>
  );
}
