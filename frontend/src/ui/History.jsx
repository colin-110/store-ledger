import { rupees } from '../core/format.js';

export default function History({ t, ledger, open }) {
  return (
    <div className="card">
      <table>
        <thead><tr><th>{t('date')}</th><th>{t('sold')}</th><th>{t('left')}</th><th>{t('cashInHand')}</th><th /></tr></thead>
        <tbody>
          {[...ledger.days].reverse().map((d) => (
            <tr key={d.date} onClick={() => open(d.date)}>
              <td>{d.date.slice(5)}</td>
              <td>{rupees(d.money.sales)}</td>
              <td>{d.products.chicken.close.birds} · ~{d.products.chicken.close.kg}</td>
              <td>{rupees(d.close.cash)}</td>
              <td>{d.flags.length + d.mismatches.length > 0 ? '⚠' : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
