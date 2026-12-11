// Always on top of the entry screens: the day's rates, the stock left and the cash in hand.
import { PRODUCTS } from '../core/ledger.js';
import { quantity, rupees } from '../core/format.js';

export default function DayStrip({ t, date, ledger, rateOn }) {
  const day = ledger.days.find((d) => d.date === date);
  const before = day ? null : ledger.days.filter((d) => d.date < date).at(-1);
  if (!day && !before) return null;
  const products = (day ?? before).products;
  const cash = (day ?? before).close.cash;
  const unitLabel = (p) => t(PRODUCTS[p].unit === 'packet' ? 'perPacket' : 'perKg');
  return (
    <div className="strip">
      <table>
        <tbody>
          {Object.keys(PRODUCTS).map((p) => {
            const r = products[p];
            const rate = rateOn(date, p);
            if (!r.stockKnown && !rate && !(day && r.sold.count)) return null;
            return (
              <tr key={p}>
                <th>{t(`product_${p}`)}</th>
                <td>{rate ? `₹${rate} ${unitLabel(p)}` : '—'}</td>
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
