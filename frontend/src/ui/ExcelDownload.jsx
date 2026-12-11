import { useEffect, useState } from 'react';
import { accountBook } from '../core/accounts.js';
import { downloadWorkbook } from './excel.js';
import { makeT } from './i18n.js';

// The books for the accountant, as an Excel file: the day on screen, or any range of days.
export default function ExcelDownload({ t, date, ledger, entries, settings }) {
  const [from, setFrom] = useState(date);
  const [to, setTo] = useState(date);
  const [msg, setMsg] = useState(null);
  useEffect(() => { setFrom(date); setTo(date); setMsg(null); }, [date]);

  const download = async () => {
    if (!from || !to || from > to) return setMsg({ error: t('rangeBad') });
    try {
      // Accountants get the books in English, whatever language the app is in.
      const book = accountBook({ t: makeT('en', settings.products), ledger, entries, from, to, shop: settings.shopName });
      await downloadWorkbook(book);
      setMsg({ ok: t('excelDone').replace('{file}', book.fileName) });
    } catch (err) {
      setMsg({ error: err.message });
    }
  };

  return (
    <details className="card excel">
      <summary><strong>{t('excelTitle')}</strong></summary>
      <small className="muted">{t('excelHelp')}</small>
      <div className="figures">
        <label>{t('from')}<input type="date" value={from} onChange={(e) => { setMsg(null); setFrom(e.target.value); }} /></label>
        <label>{t('to')}<input type="date" value={to} onChange={(e) => { setMsg(null); setTo(e.target.value); }} /></label>
      </div>
      <button type="button" className="primary wide" onClick={download}>{t('downloadExcel')}</button>
      {msg && <div className={msg.error ? 'error' : 'ok'}>{msg.error ?? msg.ok}</div>}
    </details>
  );
}
