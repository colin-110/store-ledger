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
      {productIds(t.products).filter((p) => products[p]).map((p) => {
        const r = products[p];
        const rate = rateOn(date, p);
        if (!r.stockKnown && !rate && !(day && r.sold.count)) return null;
        // Two parts that never break inside; on a narrow phone the stock part moves under the rate.
        return (
          <div key={p} className="strip-row">
            <span><strong>{t(`product_${p}`)}</strong> <span>{rate ? `₹${rate}/${t(`per_${p}`).replace(/^₹\//, '')}` : '—'}</span></span>
            {r.stockKnown && <span>{t('left')} {quantity(p, r.close, t)}</span>}
          </div>
        );
      })}
      <strong>{t('cashInHand')}: {rupees(cash)}</strong>
    </div>
  );
}
