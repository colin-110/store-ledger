// Always on top of the entry screens: the day's rates, the stock left and the cash in hand.
import { productIds } from '../core/products.js';
import { quantity, rupees } from '../core/format.js';

export default function DayStrip({ t, date, ledger, rateOn }) {
  const day = ledger.days.find((d) => d.date === date);
  const before = day ? null : ledger.days.filter((d) => d.date < date).at(-1);
  if (!day && !before) return null;
  const products = (day ?? before).products;
  const cash = (day ?? before).close.cash;
  return (
    <div className="strip">
      <table>
        <tbody>
          {productIds(t.products).filter((p) => products[p]).map((p) => {
            const r = products[p];
            const rate = rateOn(date, p);
            if (!r.stockKnown && !rate && !(day && r.sold.count)) return null;
            return (
              <tr key={p}>
                <th>{t(`product_${p}`)}</th>
                <td>{rate ? `₹${rate} ${t(`per_${p}`)}` : '—'}</td>
                <td>{r.stockKnown ? `${t('left')} ${quantity(p, r.close, t)}` : ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <strong>{t('cashInHand')}: {rupees(cash)}</strong>
    </div>
  );
}
