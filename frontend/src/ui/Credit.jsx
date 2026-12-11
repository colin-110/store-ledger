import { rupees } from '../core/format.js';

export default function Credit({ t, ledger }) {
  return (
    <>
      {ledger.creditBalances.length ? (
        <div className="card">
          <table>
            <thead><tr><th>{t('customer')}</th><th>{t('owes')}</th></tr></thead>
            <tbody>{ledger.creditBalances.map((c) => <tr key={c.customer}><td>{c.customer}</td><td>{rupees(c.balance)}</td></tr>)}</tbody>
          </table>
        </div>
      ) : <p className="notice">{t('nobodyOwes')}</p>}
      {ledger.creditFromBefore.length > 0 && (
        <div className="card">
          <h3>{t('creditFromBefore')}</h3>
          <table>
            <tbody>{ledger.creditFromBefore.map((c) => <tr key={c.customer}><td>{c.customer}</td><td>{rupees(c.amount)}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </>
  );
}
