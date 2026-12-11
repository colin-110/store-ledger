// What the shop sells. Four products are built in; Alex adds others (eggs, …) on the Settings screen.
// Entries point at a product by its id, which never changes, so renaming a product never breaks old entries.
//
// unit: 'kg'     weighed, priced per kg (chicken is also counted in birds: live: true)
//       'packet' counted, priced per piece. Masala's pieces are packets; a new product names its own
//                (egg, tray, bottle). The count is kept in the entry's `packets` field for every counted product.
// startRate is used until Alex sets a rate for the day (a "rate" entry). null = no suggestion.
//
// "meat" is the English id used in code and data; the Malayalam names are in src/ui/i18n.js.
export const PRODUCTS = {
  chicken: { live: true, unit: 'kg', startRate: 160, builtin: true },
  meat: { live: false, unit: 'kg', startRate: null, builtin: true },
  ellu: { live: false, unit: 'kg', startRate: null, builtin: true },
  masala: { live: false, unit: 'packet', startRate: null, builtin: true },
};
export const DEFAULT_PRODUCT = 'chicken';

export const PRODUCT_ID = /^[a-z0-9_]{1,30}$/;
export const MAX_PRODUCTS = 50;
const NAME_MAX = 40;
const text = (v) => typeof v === 'string' && v.trim().length > 0 && v.length <= NAME_MAX;
const pair = (en, ml) => (text(en) || text(ml) ? { en: text(en) ? en.trim() : ml.trim(), ml: text(ml) ? ml.trim() : en.trim() } : null);

// One saved product, as stored in the shop settings (settings.products[id]):
//   { en, ml, unit, unitEn, unitMl, hidden, order }
// Built-in products may only change their names, unit name, hidden, and (not chicken) unit.
// A new product needs a unit and at least one name. Returns null if it is not valid.
function readProduct(id, v) {
  if (!PRODUCT_ID.test(id) || !v || typeof v !== 'object') return null;
  const base = PRODUCTS[id];
  const unit = ['kg', 'packet'].includes(v.unit) && !base?.live ? v.unit : base?.unit;
  if (!unit) return null;
  const names = pair(v.en, v.ml);
  if (!base && !names) return null;
  return {
    live: base?.live ?? false,
    unit,
    startRate: unit === base?.unit ? base?.startRate ?? null : null,
    builtin: Boolean(base),
    hidden: v.hidden === true,
    names, // null = the built-in names from i18n.js
    unitNames: unit === 'packet' ? pair(v.unitEn, v.unitMl) : null, // null = "packet"
    order: Number.isFinite(v.order) ? v.order : 0,
  };
}

// The built-in products with Alex's saved changes, then his own products in the order he added them.
export function mergeProducts(saved) {
  const out = {};
  for (const [id, p] of Object.entries(PRODUCTS)) out[id] = { ...p, hidden: false, names: null, unitNames: null, order: 0 };
  if (!saved || typeof saved !== 'object') return out;
  for (const id of Object.keys(PRODUCTS)) {
    const p = readProduct(id, saved[id]);
    if (p) out[id] = p;
  }
  const added = Object.entries(saved)
    .filter(([id]) => !PRODUCTS[id])
    .map(([id, v]) => [id, readProduct(id, v)])
    .filter(([, p]) => p)
    .sort((a, b) => a[1].order - b[1].order)
    .slice(0, MAX_PRODUCTS - Object.keys(PRODUCTS).length);
  for (const [id, p] of added) out[id] = p;
  return out;
}

// Ids in order. Hidden products are left out unless asked for: they are not offered for new entries,
// but their old entries and stock still count.
export const productIds = (products, { hidden = false } = {}) => Object.keys(products).filter((id) => hidden || !products[id].hidden);

// A new product's id, made from its English name (or Malayalam, or a number), not used before.
export function newProductId(name, products) {
  const base = String(name ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24) || 'item';
  let id = base;
  for (let n = 2; products[id]; n++) id = `${base}_${n}`;
  return id;
}
