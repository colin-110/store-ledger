// Runs firestore.rules in the Firebase emulator: good entries are saved, bad ones are refused.
// Run with: npm run test:rules (starts the emulator; needs Java). Nothing here touches the real database.
import { test, beforeAll, afterAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, deleteDoc, getDoc, serverTimestamp } from 'firebase/firestore';

let env;
let db;
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-ledger',
    firestore: { rules: readFileSync('../firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(() => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  db = env.unauthenticatedContext().firestore(); // no sign-in, like the site
});

let n = 0;
const save = (data) => setDoc(doc(db, 'entries', `t${++n}`), data);
const sale = { date: '2026-12-01', type: 'sale', product: 'chicken', birds: 1, kg: 2.85, amount: 450, mode: 'cash', source: 'app', createdAt: serverTimestamp() };

test('a sale from the app is saved', () => assertSucceeds(save(sale)));
test('every kind of entry the app makes is saved', async () => {
  for (const e of [
    { date: '2026-12-01', type: 'rate', product: 'meat', amount: 460 },
    { date: '2026-12-01', type: 'opening', amount: 9490 },
    { date: '2026-12-01', type: 'delivery', product: 'masala', packets: 54 },
    { date: '2026-12-01', type: 'death', product: 'chicken', birds: 1, kg: 2 },
    { date: '2026-12-01', type: 'payout', amount: 700, label: 'Gokulam' },
    { date: '2026-12-01', type: 'other_income', amount: 50, label: 'liver' },
    { date: '2026-12-01', type: 'credit_paid', amount: 380, mode: 'cash', customer: 'Customer A' },
    { date: '2026-12-01', type: 'gpay_total', amount: 5500 },
    { date: '2026-12-01', type: 'written_total', product: 'chicken', label: 'closing', birds: 24, kg: 31.15 },
    { date: '2026-12-01', type: 'count', product: 'chicken', birds: 23 },
    { date: '2026-12-01', type: 'sale', product: 'ellu', kg: 1, amount: 700, mode: 'credit', customer: 'Customer B' },
    { date: '2026-12-01', type: 'credit_old', amount: 1200, customer: 'Customer C' },
  ]) await assertSucceeds(save(e));
});
test('an imported CSV row, with empty fields as null, is saved', () =>
  assertSucceeds(save({ date: '2026-12-01', type: 'payout', product: null, birds: null, packets: null, kg: null, amount: 1000, mode: null, customer: null, label: 'collection', note: null, line: 14, source: 'csv' })));

test('a bad date is refused', async () => {
  await assertFails(save({ ...sale, date: '1/12/2026' }));
  await assertFails(save({ ...sale, date: 20261201 }));
});
test('an unknown type, product or payment mode is refused', async () => {
  await assertFails(save({ ...sale, type: 'refund' }));
  await assertFails(save({ ...sale, product: 'Mutton Curry!' })); // not an id the app makes
  await assertFails(save({ ...sale, mode: 'card' }));
});
test('numbers must be numbers, 0 or more, and not absurd', async () => {
  await assertFails(save({ ...sale, amount: '450' }));
  await assertFails(save({ ...sale, kg: -1 }));
  await assertFails(save({ ...sale, amount: -5 }));
  await assertFails(save({ ...sale, birds: 1001 }));
  await assertFails(save({ ...sale, kg: 1000.5 }));
  await assertFails(save({ ...sale, amount: 10000001 }));
});
test('a credit sale, or old credit, without a customer is refused', async () => {
  await assertFails(save({ ...sale, mode: 'credit' }));
  await assertFails(save({ date: '2026-12-01', type: 'credit_old', amount: 500 }));
});
test('any field the app does not use is refused', () => assertFails(save({ ...sale, price: 5 })));
test('text longer than 200 characters is refused', () => assertFails(save({ ...sale, note: 'x'.repeat(201) })));
test('an entry without a date or type is refused', async () => {
  const { date: _d, ...noDate } = sale;
  const { type: _t, ...noType } = sale;
  await assertFails(save(noDate));
  await assertFails(save(noType));
});

test('an entry can be read, changed to something valid, and deleted', async () => {
  await assertSucceeds(save(sale));
  const ref = doc(db, 'entries', `t${n}`);
  await assertSucceeds(getDoc(ref));
  await assertSucceeds(updateDoc(ref, { amount: 460 }));
  await assertFails(updateDoc(ref, { amount: -1 }));
  await assertFails(updateDoc(ref, { type: 'refund' }));
  await assertSucceeds(deleteDoc(ref));
});

// ---- settings/shop ----
const settings = (data, id = 'shop') => setDoc(doc(db, 'settings', id), data, { merge: true });

test('shop settings are saved and read', async () => {
  await assertSucceeds(settings({ shopName: "St. Joseph's Chicken Stall", showRateToOwner: false, maxBirdsPerSale: 25, maxKgPerSale: 12.5, rateWarnLow: 0.5, rateWarnHigh: 1.5 }));
  await assertSucceeds(getDoc(doc(db, 'settings', 'shop')));
});
test('products Alex adds are saved, and entries for them too', async () => {
  await assertSucceeds(settings({ products: { eggs: { en: 'Eggs', ml: 'മുട്ട', unit: 'packet', unitEn: 'egg', unitMl: 'മുട്ട', order: 1 }, ellu: { hidden: true } } }));
  await assertSucceeds(save({ date: '2026-12-01', type: 'sale', product: 'eggs', packets: 6, amount: 42, mode: 'cash' }));
});
test('more than 50 products are refused', () =>
  assertFails(settings({ products: Object.fromEntries(Array.from({ length: 51 }, (_, i) => [`p${i}`, { en: `P${i}`, unit: 'kg' }])) })));

test('bad settings are refused', async () => {
  await assertFails(settings({ shopName: '' }));
  await assertFails(settings({ shopName: 'x'.repeat(101) }));
  await assertFails(settings({ showRateToOwner: 'yes' }));
  await assertFails(settings({ maxBirdsPerSale: 2.5 }));
  await assertFails(settings({ maxBirdsPerSale: 0 }));
  await assertFails(settings({ maxKgPerSale: -1 }));
  await assertFails(settings({ rateWarnLow: 1.2 }));
  await assertFails(settings({ rateWarnHigh: 0.9 }));
  await assertFails(settings({ theme: 'dark' }));
});
test('only the one settings document can be written', () => assertFails(settings({ shopName: 'x' }, 'other')));

// ---- customers: credit customers' names and phone numbers ----
const customer = (data, id = 'c1') => setDoc(doc(db, 'customers', id), data);

test('a customer with a phone number is saved, read, changed and removed', async () => {
  await assertSucceeds(customer({ name: 'Customer A', phone: '+919876543210', createdAt: serverTimestamp() }));
  await assertSucceeds(customer({ name: 'Customer B', phone: '04842123456' }, 'c2'));
  const ref = doc(db, 'customers', 'c1');
  await assertSucceeds(getDoc(ref));
  await assertSucceeds(updateDoc(ref, { phone: '+919876500000' }));
  await assertSucceeds(updateDoc(ref, { phone: null }));
  await assertSucceeds(deleteDoc(ref));
});
test('a bad customer is refused', async () => {
  await assertFails(customer({ name: '', phone: '+919876543210' }));
  await assertFails(customer({ name: 'x'.repeat(201), phone: '+919876543210' }));
  await assertFails(customer({ phone: '+919876543210' }));
  await assertFails(customer({ name: 'Customer A', phone: '98765 43210' }));
  await assertFails(customer({ name: 'Customer A', phone: 'call me' }));
  await assertFails(customer({ name: 'Customer A', phone: 9876543210 }));
  await assertFails(customer({ name: 'Customer A', phone: '+919876543210', balance: 500 }));
});

test('a UPI ID is saved; empty clears it; anything else is refused', async () => {
  await assertSucceeds(settings({ upiId: '9876543210@okaxis' }));
  await assertSucceeds(settings({ upiId: 'st.josephs-stall@ybl' }));
  await assertSucceeds(settings({ upiId: '' }));
  await assertFails(settings({ upiId: 'not a upi' }));
  await assertFails(settings({ upiId: '9876543210' }));
  await assertFails(settings({ upiId: 42 }));
});
