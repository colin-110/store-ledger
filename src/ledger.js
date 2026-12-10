// All of the shop's arithmetic lives here: entries in, numbers out.
// No React and no Firestore, so the same code runs in the app, in scripts/report.js and in the tests.

export const SETTINGS = {
  shopName: "St. Joseph's Chicken Stall",
  amountRoundTo: 10,   // suggested amounts are rounded down to this many rupees
  maxBirdsPerSale: 20,
  maxKgPerSale: 10,
  rateWarnLow: 0.6,    // ask before saving a sale below 60% of the day's rate...
  rateWarnHigh: 1.4,   // ...or above 140% of it: probably a typing mistake
  kgDriftAlert: null,  // kg left on paper when the chicken runs out is always shown; set a number (e.g. 3) to flag beyond it
  showRateToOwner: true,  // the effective ₹/kg is shown on the owner's screen and in the WhatsApp summary
};

// "meat" is the English name used everywhere in code and data; the Malayalam label is in src/i18n.js.
// unit: what the price is per. kg products are weighed; masala is counted and priced by the packet.
// startRate is used until Alex sets a rate for the day (a "rate" entry). Prices change daily,
// so the app asks for the day's rates before the first sale. The rate only suggests an amount
// and spots typos. null = no suggestion.
export const PRODUCTS = {
  chicken: { live: true, unit: 'kg', startRate: 160 },  // counted in birds, priced by the kg
  meat: { live: false, unit: 'kg', startRate: null },
  ellu: { live: false, unit: 'kg', startRate: null },
  masala: { live: false, unit: 'packet', startRate: null }, // counted in packets, priced per packet
};
const byPacket = (p) => PRODUCTS[p]?.unit === 'packet';
export const DEFAULT_PRODUCT = 'chicken';

export const TYPES = [
  'rate',          // the day's rate per kg for a product, set by Alex; carries over until changed
  'opening',       // starting stock (per product) or cash (product left empty)
  'delivery',      // stock received
  'sale',          // one customer: birds or packets, kg, amount paid, cash/gpay/credit
  'death',         // chicken that died after delivery
  'other_income',  // anything else that brings in money
  'payout',        // money paid out of the drawer
  'gpay_total',    // old ledger pages: the day's GPay total, taken out of the cash count
  'credit_paid',   // a customer paying back what they owe
  'written_total', // a total Alex wrote by hand, kept to compare against
  'count',         // Alex's correction: the stock he actually has now (birds, kg or packets); any field left empty is unchanged
];
export const MODES = ['cash', 'gpay', 'credit'];

const round = (n, dp = 2) => Math.round(n * 10 ** dp) / 10 ** dp;
const kg3 = (n) => round(n, 3);

function toNumber(v) {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

function toText(v) {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

// Accepts 2026-12-01 or the way the ledger writes it, 1/12/2026. Anything else is returned as-is and fails the check.
export function toDate(v) {
  const s = toText(v);
  if (!s) return null;
  let y, mo, d;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) [, y, mo, d] = m;
  else {
    m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
    if (!m) return s;
    [, d, mo, y] = m;
  }
  const dt = new Date(Date.UTC(+y, +mo - 1, +d));
  if (dt.getUTCFullYear() !== +y || dt.getUTCMonth() !== +mo - 1 || dt.getUTCDate() !== +d) return s;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function normalizeEntry(raw) {
  const type = toText(raw.type)?.toLowerCase() ?? null;
  const product = toText(raw.product)?.toLowerCase() ?? null;
  const usesProduct = ['rate', 'opening', 'delivery', 'sale', 'death', 'written_total', 'count'].includes(type);
  return {
    ...(raw.id ? { id: raw.id } : {}),
    ...(raw.line ? { line: raw.line } : {}),
    // Order within the day: the app passes the time it was saved; CSV rows use their line number.
    ...(typeof raw.order === 'number' ? { order: raw.order } : {}),
    date: toDate(raw.date),
    type,
    // An opening row without a product is the opening cash.
    product: usesProduct && !(type === 'opening' && !product) ? product ?? DEFAULT_PRODUCT : product,
    birds: toNumber(raw.birds),
    packets: toNumber(raw.packets),
    kg: toNumber(raw.kg),
    amount: toNumber(raw.amount),
    mode: toText(raw.mode)?.toLowerCase() ?? null,
    customer: toText(raw.customer),
    label: toText(raw.label),
    note: toText(raw.note),
  };
}

// Returns { errors, warnings }. An entry with errors is left out of every total.
// Warnings marked confirm: the app asks "Save anyway?" before saving.
// rate: the day's rate for this product (see rateLookup); defaults to the product's starting rate.
export function checkEntry(e, { rate } = {}) {
  const errors = [];
  const warnings = [];
  const err = (field, message) => errors.push({ field, message });
  const warn = (field, message, confirm = false) => warnings.push({ field, message, confirm });
  const has = (f) => e[f] !== null && e[f] !== undefined && !Number.isNaN(e[f]);

  if (!e.date) err('date', 'date is missing');
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date)) err('date', `date "${e.date}" not understood (write 2026-12-01 or 1/12/2026)`);

  if (!TYPES.includes(e.type)) {
    err('type', `unknown type "${e.type ?? ''}"`);
    return { errors, warnings };
  }
  for (const f of ['birds', 'packets', 'kg', 'amount']) if (Number.isNaN(e[f])) err(f, `${f} is not a number`);

  const product = e.product ? PRODUCTS[e.product] : null;
  if (e.product && !product) err('product', `unknown product "${e.product}" (use ${Object.keys(PRODUCTS).join(', ')})`);
  const live = product?.live;
  const packet = product?.unit === 'packet';

  const birds = (min) => {
    if (!live) {
      if (has('birds') && e.birds !== 0) err('birds', `${e.product} is not counted in birds`);
      return;
    }
    if (!has('birds')) err('birds', 'number of birds is missing');
    else if (!Number.isInteger(e.birds) || e.birds < min) err('birds', `birds must be a whole number, ${min} or more`);
  };
  const packets = (min) => {
    if (!packet) {
      if (has('packets') && e.packets !== 0) err('packets', `${e.product} is not counted in packets`);
      return;
    }
    if (!has('packets')) err('packets', 'number of packets is missing');
    else if (!Number.isInteger(e.packets) || e.packets < min) err('packets', `packets must be a whole number, ${min} or more`);
  };
  const noKg = () => {
    if (packet && has('kg') && e.kg !== 0) err('kg', `${e.product} is counted in packets, not kg`);
  };
  const amount = (min = 0) => {
    if (!has('amount')) err('amount', 'amount is missing');
    else if (e.amount < min) err('amount', `amount must be at least ${min}`);
  };

  switch (e.type) {
    case 'rate':
      if (!has('amount') || e.amount <= 0) err('amount', `rate per ${product?.unit ?? 'kg'} must be more than 0`);
      break;
    case 'opening':
      if (!e.product) amount(0); // opening cash
      else {
        birds(0);
        packets(0);
        noKg();
        if (!packet && (!has('kg') || e.kg < 0)) err('kg', 'opening kg must be 0 or more');
      }
      break;
    case 'delivery':
      birds(1);
      packets(1);
      noKg();
      if (!packet && (!has('kg') || e.kg <= 0)) err('kg', 'delivered kg must be more than 0');
      break;
    case 'sale':
      birds(1);
      packets(1);
      noKg();
      if (live && has('birds') && e.birds > SETTINGS.maxBirdsPerSale) warn('birds', `${e.birds} birds in one sale: is that right?`, true);
      if (!packet) {
        if (!has('kg')) warn('kg', 'kg missing: this sale is left out of the stock and the rate');
        else if (e.kg <= 0) err('kg', 'kg must be more than 0');
        else if (e.kg > SETTINGS.maxKgPerSale) warn('kg', `${e.kg} kg in one sale: is that right?`, true);
      }
      amount(0);
      if (e.mode && !MODES.includes(e.mode)) err('mode', `payment must be one of ${MODES.join(', ')}`);
      if (e.mode === 'credit' && !e.customer) err('customer', 'a credit sale needs a customer');
      {
        const dayRate = rate ?? product?.startRate;
        const qty = packet ? e.packets : e.kg;
        if (dayRate && qty > 0 && has('amount') && e.amount > 0) {
          const r = e.amount / qty;
          if (r < dayRate * SETTINGS.rateWarnLow || r > dayRate * SETTINGS.rateWarnHigh)
            warn('amount', `works out to ₹${Math.round(r)}/${product.unit} against the day's ₹${dayRate}: is that right?`, true);
        }
      }
      break;
    case 'death':
      if (!live) err('product', 'only live birds can die');
      birds(1);
      if (has('kg') && e.kg < 0) err('kg', 'kg cannot be negative');
      break;
    case 'other_income':
    case 'payout':
    case 'gpay_total':
      amount(0);
      break;
    case 'credit_paid':
      if (!e.customer) err('customer', 'who paid back is missing');
      amount(1);
      if (e.mode && !['cash', 'gpay'].includes(e.mode)) err('mode', 'paid back by cash or gpay');
      break;
    case 'count': {
      if (!e.product) err('product', 'which product was counted?');
      if (live) {
        if (has('birds') && (!Number.isInteger(e.birds) || e.birds < 0)) err('birds', 'birds must be a whole number, 0 or more');
      } else if (has('birds') && e.birds !== 0) err('birds', `${e.product} is not counted in birds`);
      if (packet) {
        noKg();
        if (has('packets') && (!Number.isInteger(e.packets) || e.packets < 0)) err('packets', 'packets must be a whole number, 0 or more');
      } else {
        if (has('packets') && e.packets !== 0) err('packets', `${e.product} is not counted in packets`);
        if (has('kg') && e.kg < 0) err('kg', 'kg must be 0 or more');
      }
      if (!has('birds') && !has('kg') && !has('packets')) err('kg', 'nothing was counted');
      break;
    }
    case 'written_total':
      if (!['sales', 'closing', 'cash'].includes(e.label)) err('label', 'label must be "sales", "closing" or "cash"');
      break;
  }
  return { errors, warnings };
}

// The day's rate for a product: the latest "rate" entry on or before that date,
// else the product's starting rate. Several rate entries on one day: the last one counts.
export function rateLookup(entries) {
  const byProduct = new Map();
  for (const raw of entries) {
    const e = normalizeEntry(raw);
    if (e.type !== 'rate' || checkEntry(e).errors.length) continue;
    if (!byProduct.has(e.product)) byProduct.set(e.product, []);
    byProduct.get(e.product).push(e);
  }
  for (const list of byProduct.values()) list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return (date, product = DEFAULT_PRODUCT) => {
    let found = null;
    for (const e of byProduct.get(product) ?? []) if (e.date <= date) found = e;
    return found ? found.amount : PRODUCTS[product]?.startRate ?? null;
  };
}

// The usual price at the day's rate. By weight it is rounded down the way Alex does;
// packets are just counted. He can always change it.
export function suggestAmount(qty, rate, unit = 'kg') {
  if (!rate || !(qty > 0)) return null;
  if (unit === 'packet') return qty * rate;
  return Math.floor((qty * rate) / SETTINGS.amountRoundTo) * SETTINGS.amountRoundTo;
}

// Most frequent values, for the type-or-pick lists in the app.
export function commonValues(entries, field, { type = 'sale', product, limit = 12 } = {}) {
  const counts = new Map();
  for (const raw of entries) {
    const e = normalizeEntry(raw);
    if (e.type !== type || (product && e.product !== product)) continue;
    const v = e[field];
    if (v === null || v === undefined || Number.isNaN(v)) continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([v]) => v);
}

const emptyStock = () => Object.fromEntries(Object.keys(PRODUCTS).map((p) => [p, { birds: 0, packets: 0, kg: 0 }]));
const sum = (list, f) => list.reduce((s, e) => s + (e[f] ?? 0), 0);

export function computeLedger(rawEntries) {
  const accepted = [];
  const rejected = [];
  const rateOn = rateLookup(rawEntries);
  for (const raw of rawEntries) {
    const e = normalizeEntry(raw);
    const { errors, warnings } = checkEntry(e, { rate: e.product ? rateOn(e.date, e.product) : null });
    if (errors.length) rejected.push({ entry: e, errors });
    else accepted.push({ ...e, warnings });
  }

  const byDate = new Map();
  for (const e of accepted) {
    if (!byDate.has(e.date)) byDate.set(e.date, []);
    byDate.get(e.date).push(e);
  }
  // Within a day, entries are taken in the order they were made, so a stock correction
  // applies to what was on paper at that moment.
  const when = (e) => [e.order ?? 0, e.line ?? 0];
  for (const list of byDate.values())
    list.sort((a, b) => when(a)[0] - when(b)[0] || when(a)[1] - when(b)[1]);
  const dates = [...byDate.keys()].sort();

  let cash = null;
  let stock = null;
  // Stock is only counted for a product once an opening or a delivery has been entered for it.
  // Before that, what is left is unknown (the old pages never say how much meat came in).
  const counted = new Set();
  const credit = new Map();      // what each customer owes, from credit sales in these records
  const fromBefore = new Map();  // paid back beyond that: debt from before the records began
  const days = [];

  for (const date of dates) {
    const list = byDate.get(date);
    const of = (type, product) => list.filter((e) => e.type === type && (product === undefined || e.product === product));
    const flags = [];

    // Opening rows reset what was carried over from the day before.
    const openingCash = of('opening').filter((e) => !e.product).at(-1);
    if (openingCash) cash = openingCash.amount;
    if (cash === null) {
      cash = 0;
      flags.push('no opening cash before this day: cash started from 0');
    }
    if (!stock) stock = emptyStock();
    for (const o of of('opening').filter((e) => e.product)) stock[o.product] = { birds: o.birds ?? 0, packets: o.packets ?? 0, kg: o.kg ?? 0 };
    for (const e of list) if (['opening', 'delivery', 'count'].includes(e.type)) counted.add(e.product);

    const open = { cash, stock: structuredClone(stock) };
    const products = {};
    for (const p of Object.keys(PRODUCTS)) {
      const sales = of('sale', p);
      const withKg = sales.filter((s) => s.kg > 0);
      const delivered = of('delivery', p);
      const died = of('death', p);
      const row = {
        delivered: { birds: sum(delivered, 'birds'), packets: sum(delivered, 'packets'), kg: kg3(sum(delivered, 'kg')) },
        sold: {
          count: sales.length,
          birds: sum(sales, 'birds'),
          packets: sum(sales, 'packets'),
          kg: kg3(sum(sales, 'kg')),
          amount: round(sum(sales, 'amount')),
          kgMissing: byPacket(p) ? 0 : sales.length - withKg.length,
          ratePerKg: withKg.length ? round(sum(withKg, 'amount') / sum(withKg, 'kg'), 1) : null,
        },
        died: { birds: sum(died, 'birds'), kg: kg3(sum(died, 'kg')), kgUnknown: died.filter((d) => d.kg === null).length },
      };
      const before = stock[p];
      // Walk the day in order. A "count" entry replaces the paper stock with what Alex actually has,
      // and the change is kept so the Day screen can show it.
      let run = { ...before };
      row.changes = [];
      for (const e of list) {
        if (e.product !== p) continue;
        const sign = e.type === 'delivery' ? 1 : e.type === 'sale' || e.type === 'death' ? -1 : 0;
        if (sign) run = { birds: run.birds + sign * (e.birds ?? 0), packets: run.packets + sign * (e.packets ?? 0), kg: kg3(run.kg + sign * (e.kg ?? 0)) };
        if (e.type === 'count') {
          const now = { birds: e.birds ?? run.birds, packets: e.packets ?? run.packets, kg: e.kg ?? run.kg };
          row.changes.push({ from: run, to: now, diff: { birds: now.birds - run.birds, packets: now.packets - run.packets, kg: kg3(now.kg - run.kg) }, line: e.line, id: e.id });
          run = now;
        }
      }
      row.close = { birds: run.birds, packets: run.packets, kg: kg3(run.kg) };
      row.stockKnown = counted.has(p);
      // Worth showing: anything sold or received today, or stock still on hand.
      row.active = Boolean(row.sold.count || row.died.birds || row.changes.length || (row.stockKnown && (row.delivered.birds || row.delivered.packets
        || row.delivered.kg || before.birds || before.packets || before.kg || row.close.birds || row.close.packets || row.close.kg)));
      if (row.stockKnown && row.sold.kgMissing) flags.push(`${p}: ${row.sold.kgMissing} sale(s) without kg, so kg left is too high by that much`);
      if (row.stockKnown && byPacket(p) && row.close.packets < 0) flags.push(`${p}: more packets sold than were in stock (${row.close.packets})`);
      if (row.died.kgUnknown) flags.push(`${p}: ${row.died.kgUnknown} dead bird(s) without kg, so kg left is too high by that much`);
      if (row.stockKnown && PRODUCTS[p].live && row.close.birds < 0) flags.push(`${p}: more birds sold than were in stock (${row.close.birds})`);
      if (row.stockKnown && PRODUCTS[p].live && row.close.birds > 0 && row.close.kg < 0)
        flags.push(`${p}: ${row.close.birds} bird(s) left but the paper kg is below 0 (${row.close.kg} kg)`);
      // When the last bird is sold, whatever kg is left on paper is the batch's real weight drift.
      row.drift = null;
      if (row.stockKnown && PRODUCTS[p].live && row.close.birds === 0 && before.birds + row.delivered.birds > 0) {
        row.drift = row.close.kg;
        if (SETTINGS.kgDriftAlert !== null && Math.abs(row.drift) > SETTINGS.kgDriftAlert)
          flags.push(`${p}: birds ran out with ${row.drift} kg left on paper (normal is within ±${SETTINGS.kgDriftAlert} kg)`);
      }
      row.rate = rateOn(date, p);
      stock[p] = row.close;
      products[p] = row;
    }

    const sales = of('sale');
    const isCash = (e) => !e.mode || e.mode === 'cash';
    const money = {
      sales: round(sum(sales, 'amount')),
      salesCash: round(sum(sales.filter(isCash), 'amount')),
      salesGpay: round(sum(sales.filter((s) => s.mode === 'gpay'), 'amount')),
      salesCredit: round(sum(sales.filter((s) => s.mode === 'credit'), 'amount')),
      otherIncome: round(sum(of('other_income'), 'amount')),
      payouts: of('payout').map((p) => ({ label: p.label, amount: p.amount })),
      payoutsTotal: round(sum(of('payout'), 'amount')),
      gpayTotal: round(sum(of('gpay_total'), 'amount')),
      creditPaid: round(sum(of('credit_paid'), 'amount')),
      creditPaidCash: round(sum(of('credit_paid').filter(isCash), 'amount')),
    };
    cash = round(cash + money.salesCash + money.otherIncome + money.creditPaidCash - money.payoutsTotal - money.gpayTotal);
    if (cash < 0) flags.push(`cash in hand is below 0 (₹${cash})`);

    for (const s of sales.filter((s) => s.mode === 'credit')) credit.set(s.customer, (credit.get(s.customer) ?? 0) + s.amount);
    // A payment bigger than what these records say the customer owes settles a debt from before
    // the records began: it is not an advance on the next credit sale.
    money.creditPaidFromBefore = 0;
    for (const c of of('credit_paid')) {
      const owed = credit.get(c.customer) ?? 0;
      const extra = Math.max(0, c.amount - owed);
      credit.set(c.customer, owed - (c.amount - extra));
      if (extra) {
        fromBefore.set(c.customer, (fromBefore.get(c.customer) ?? 0) + extra);
        money.creditPaidFromBefore = round(money.creditPaidFromBefore + extra);
      }
    }
    const creditOutstanding = round([...credit.values()].reduce((a, b) => a + b, 0));

    // Compare with the totals he wrote by hand.
    const mismatches = [];
    for (const w of of('written_total')) {
      const p = products[w.product];
      const ours =
        w.label === 'sales' ? { birds: p.sold.birds, packets: p.sold.packets, kg: p.sold.kg, amount: p.sold.amount }
        : w.label === 'closing' ? { birds: p.close.birds, packets: p.close.packets, kg: p.close.kg, amount: null }
        : { birds: null, packets: null, kg: null, amount: cash };
      for (const f of ['birds', 'packets', 'kg', 'amount']) {
        if (w[f] === null || ours[f] === null) continue;
        if (Math.abs(w[f] - ours[f]) > (f === 'kg' ? 0.0005 : 0.005))
          mismatches.push({ what: w.label, product: w.label === 'cash' ? null : w.product, field: f, written: w[f], computed: ours[f], line: w.line });
      }
    }

    const warnings = list.flatMap((e) => e.warnings.map((w) => ({ ...w, line: e.line, id: e.id })));
    days.push({ date, open, products, money, close: { cash, stock: structuredClone(stock) }, creditOutstanding, mismatches, flags, warnings });
  }

  const creditBalances = [...credit.entries()]
    .map(([customer, balance]) => ({ customer, balance: round(balance) }))
    .filter((c) => c.balance > 0)
    .sort((a, b) => b.balance - a.balance);
  const creditFromBefore = [...fromBefore.entries()]
    .map(([customer, amount]) => ({ customer, amount: round(amount) }))
    .sort((a, b) => b.amount - a.amount);

  return { days, rejected, creditBalances, creditFromBefore };
}
