// Load old ledger pages from data.csv, and download everything as CSV.
import { useMemo, useState } from 'react';
import { checkEntry, computeLedger, normalizeEntry } from '../core/ledger.js';
import { parseCsv, toCsv } from '../core/csv.js';
import { todayIso } from '../core/format.js';
import { forSaving } from '../data/store.js';
import { useStore } from './StoreContext.js';

export default function Import({ t, entries, settings }) {
  const store = useStore();
  const [rows, setRows] = useState(null);
  const [status, setStatus] = useState('');
  const preview = useMemo(() => (rows ? computeLedger(rows, settings) : null), [rows, settings]);
  const already = entries.some((e) => e.source === 'csv');

  const read = async (file) => {
    setStatus('');
    setRows(parseCsv(await file.text()));
  };
  const upload = async () => {
    const good = rows.map(normalizeEntry).filter((e) => !checkEntry(e, { settings }).errors.length);
    const count = await store.importEntries(good.map((e) => forSaving(e, 'csv')));
    setStatus(`${t('importDone')}: ${count}`);
    setRows(null);
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([toCsv(entries.map(normalizeEntry))], { type: 'text/csv' }));
    Object.assign(document.createElement('a'), { href: url, download: `ledger-${todayIso()}.csv` }).click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="card">
      <small>{t('importTitle')}</small>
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
