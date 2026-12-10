// All of the shop's arithmetic lives here: entries in, numbers out.
// No React and no Firestore, so the same code runs in the app, in scripts/report.js and in the tests.

export const SETTINGS = {
  shopName: "St. Joseph's Chicken Stall",
  amountRoundTo: 10,   // suggested amounts are rounded down to this many rupees
  maxBirdsPerSale: 20,
  maxKgPerSale: 10,
  rateWarnLow: 0.6,    // warn when a sale works out below 60% of the product's rate...
  rateWarnHigh: 1.4,   // ...or above 140% of it: probably a typing mistake
  kgDriftAlert: 2,     // kg still left on paper when the chicken runs out; more than this is flagged
  showRateToOwner: false, // the effective ₹/kg is Alex's information unless he decides otherwise
};

// "meat" is the English name used everywhere in code and data; the Malayalam label is in src/i18n.js.
// ratePerKg is only used to suggest an amount and to spot typos. null = no suggestion.
export const PRODUCTS = {
  chicken: { live: true, ratePerKg: 160 }, // counted in birds and kg
  mutton: { live: false, ratePerKg: null }, // TODO: ask Alex for the usual rate
  meat: { live: false, ratePerKg: null },   // TODO: ask Alex for the usual rate
};
export const DEFAULT_PRODUCT = 'chicken';

export const TYPES = [
  'opening',       // starting stock (per product) or cash (product left empty)
  'delivery',      // stock received
  'sale',          // one customer: birds, kg, amount paid, cash/gpay/credit
  'death',         // chicken that died after delivery
  'other_income',  // liver and other extras
  'payout',        // money paid out of the drawer
  'gpay_total',    // old ledger pages: the day's GPay total, taken out of the cash count
  'credit_paid',   // a customer paying back what they owe
  'written_total', // a total Alex wrote by hand, kept to compare against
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
  const usesProduct = ['opening', 'delivery', 'sale', 'death', 'written_total'].includes(type);
  return {
    ...(raw.id ? { id: raw.id } : {}),
    ...(raw.line ? { line: raw.line } : {}),
    date: toDate(raw.date),
    type,
    // An opening row without a product is the opening cash.
    product: usesProduct && !(type === 'opening' && !product) ? product ?? DEFAULT_PRODUCT : product,
    birds: toNumber(raw.birds),
    kg: toNumber(raw.kg),
    amount: toNumber(raw.amount),
    mode: toText(raw.mode)?.toLowerCase() ?? null,
    customer: toText(raw.customer),
    label: toText(raw.label),
    note: toText(raw.note),
  };
}

// Returns { errors, warnings }. An entry with errors is left out of every total.
export function checkEntry(e) {
  const errors = [];
  const warnings = [];
  const err = (field, message) => errors.push({ field, message });
  const warn = (field, message) => warnings.push({ field, message });
  const has = (f) => e[f] !== null && e[f] !== undefined && !Number.isNaN(e[f]);

  if (!e.date) err('date', 'date is missing');
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date)) err('date', `date "${e.date}" not understood (write 2026-12-01 or 1/12/2026)`);

  if (!TYPES.includes(e.type)) {
    err('type', `unknown type "${e.type ?? ''}"`);
    return { errors, warnings };
  }
  for (const f of ['birds', 'kg', 'amount']) if (Number.isNaN(e[f])) err(f, `${f} is not a number`);

  const product = e.product ? PRODUCTS[e.product] : null;
  if (e.product && !product) err('product', `unknown product "${e.product}" (use ${Object.keys(PRODUCTS).join(', ')})`);
  const live = product?.live;

  const birds = (min, max = Infinity) => {
    if (!live) {
      if (has('birds') && e.birds !== 0) err('birds', `${e.product} is not counted in birds`);
      return;
    }
    if (!has('birds')) err('birds', 'number of birds is missing');
    else if (!Number.isInteger(e.birds) || e.birds < min || e.birds > max)
      err('birds', `birds must be a whole number from ${min} to ${max === Infinity ? 'any' : max}`);
  };
  const amount = (min = 0) => {
    if (!has('amount')) err('amount', 'amount is missing');
    else if (e.amount < min) err('amount', `amount must be at least ${min}`);
  };

  switch (e.type) {
    case 'opening':
      if (!e.product) amount(0); // opening cash
      else {
        birds(0);
        if (!has('kg') || e.kg < 0) err('kg', 'opening kg must be 0 or more');
      }
      break;
    case 'delivery':
      birds(1);
      if (!has('kg') || e.kg <= 0) err('kg', 'delivered kg must be more than 0');
      break;
    case 'sale':
      birds(1, SETTINGS.maxBirdsPerSale);
      if (!has('kg')) warn('kg', 'kg missing: this sale is left out of the stock and the rate');
      else if (e.kg <= 0 || e.kg > SETTINGS.maxKgPerSale) err('kg', `kg must be more than 0 and at most ${SETTINGS.maxKgPerSale}`);
      amount(0);
      if (e.mode && !MODES.includes(e.mode)) err('mode', `payment must be one of ${MODES.join(', ')}`);
      if (e.mode === 'credit' && !e.customer) err('customer', 'a credit sale needs a customer');
      if (product?.ratePerKg && has('kg') && has('amount') && e.kg > 0 && e.amount > 0) {
        const rate = e.amount / e.kg;
        if (rate < product.ratePerKg * SETTINGS.rateWarnLow || rate > product.ratePerKg * SETTINGS.rateWarnHigh)
          warn('amount', `works out to ₹${Math.round(rate)}/kg against the usual ₹${product.ratePerKg}: typing mistake?`);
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
    case 'written_total':
      if (!['sales', 'closing', 'cash'].includes(e.label)) err('label', 'label must be "sales", "closing" or "cash"');
      break;
  }
  return { errors, warnings };
}

// The usual price for this weight, rounded down the way Alex does. He can always change it.
export function suggestAmount(kg, product = DEFAULT_PRODUCT) {
  const rate = PRODUCTS[product]?.ratePerKg;
  if (!rate || !(kg > 0)) return null;
  return Math.floor((kg * rate) / SETTINGS.amountRoundTo) * SETTINGS.amountRoundTo;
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

const emptyStock = () => Object.fromEntries(Object.keys(PRODUCTS).map((p) => [p, { birds: 0, kg: 0 }]));
const sum = (list, f) => list.reduce((s, e) => s + (e[f] ?? 0), 0);

export function computeLedger(rawEntries) {
  const accepted = [];
  const rejected = [];
  for (const raw of rawEntries) {
    const e = normalizeEntry(raw);
    const { errors, warnings } = checkEntry(e);
    if (errors.length) rejected.push({ entry: e, errors });
    else accepted.push({ ...e, warnings });
  }

  const byDate = new Map();
  for (const e of accepted) {
    if (!byDate.has(e.date)) byDate.set(e.date, []);
    byDate.get(e.date).push(e);
  }
  const dates = [...byDate.keys()].sort();

  let cash = null;
  let stock = null;
  const credit = new Map();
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
    for (const o of of('opening').filter((e) => e.product)) stock[o.product] = { birds: o.birds ?? 0, kg: o.kg };

    const open = { cash, stock: structuredClone(stock) };
    const products = {};
    for (const p of Object.keys(PRODUCTS)) {
      const sales = of('sale', p);
      const withKg = sales.filter((s) => s.kg > 0);
      const delivered = of('delivery', p);
      const died = of('death', p);
      const row = {
        delivered: { birds: sum(delivered, 'birds'), kg: kg3(sum(delivered, 'kg')) },
        sold: {
          count: sales.length,
          birds: sum(sales, 'birds'),
          kg: kg3(sum(sales, 'kg')),
          amount: round(sum(sales, 'amount')),
          kgMissing: sales.length - withKg.length,
          ratePerKg: withKg.length ? round(sum(withKg, 'amount') / sum(withKg, 'kg'), 1) : null,
        },
        died: { birds: sum(died, 'birds'), kg: kg3(sum(died, 'kg')), kgUnknown: died.filter((d) => d.kg === null).length },
      };
      const before = stock[p];
      row.close = {
        birds: before.birds + row.delivered.birds - row.sold.birds - row.died.birds,
        kg: kg3(before.kg + row.delivered.kg - row.sold.kg - row.died.kg),
      };
      if (row.sold.kgMissing) flags.push(`${p}: ${row.sold.kgMissing} sale(s) without kg, so kg left is too high by that much`);
      if (row.died.kgUnknown) flags.push(`${p}: ${row.died.kgUnknown} dead bird(s) without kg, so kg left is too high by that much`);
      if (PRODUCTS[p].live && row.close.birds < 0) flags.push(`${p}: more birds sold than were in stock (${row.close.birds})`);
      // When the last bird is sold, whatever kg is left on paper is the batch's real weight drift.
      row.drift = null;
      if (PRODUCTS[p].live && row.close.birds === 0 && before.birds + row.delivered.birds > 0) {
        row.drift = row.close.kg;
        if (Math.abs(row.drift) > SETTINGS.kgDriftAlert)
          flags.push(`${p}: birds ran out with ${row.drift} kg left on paper (normal is within ±${SETTINGS.kgDriftAlert} kg)`);
      }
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
    for (const c of of('credit_paid')) credit.set(c.customer, (credit.get(c.customer) ?? 0) - c.amount);
    const creditOutstanding = round([...credit.values()].reduce((a, b) => a + b, 0));

    // Compare with the totals he wrote by hand.
    const mismatches = [];
    for (const w of of('written_total')) {
      const p = products[w.product];
      const ours =
        w.label === 'sales' ? { birds: p.sold.birds, kg: p.sold.kg, amount: p.sold.amount }
        : w.label === 'closing' ? { birds: p.close.birds, kg: p.close.kg, amount: null }
        : { birds: null, kg: null, amount: cash };
      for (const f of ['birds', 'kg', 'amount']) {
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
    .filter((c) => c.balance !== 0)
    .sort((a, b) => b.balance - a.balance);

  return { days, rejected, creditBalances };
}
