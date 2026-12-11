// Credit customers: phone numbers, the Credit list, contacts picked from the phone, the reminder, times.
import { test, expect, vi, afterEach } from 'vitest';
import {
  canPickContacts, cleanPhone, contactSaves, creditCustomers, entryTime, findCustomer, longDay, nameKey, pickContacts,
  reminderText, showDate, showPhone, whatsappLink,
} from '../../src/core/credit.js';
import { computeLedger } from '../../src/core/ledger.js';
import { makeT } from '../../src/ui/i18n.js';

afterEach(() => vi.unstubAllGlobals());

test('a typed or picked number is made ready to save; anything else is refused', () => {
  expect(cleanPhone('98765 43210')).toBe('+919876543210');
  expect(cleanPhone('098765-43210')).toBe('+919876543210');
  expect(cleanPhone('91 98765 43210')).toBe('+919876543210');
  expect(cleanPhone('+91 (98765) 43210')).toBe('+919876543210');
  expect(cleanPhone('+971 50 123 4567')).toBe('+971501234567');
  expect(cleanPhone('0484 2123456')).toBe('04842123456'); // a landline stays as typed
  expect(cleanPhone('')).toBeNull();
  expect(cleanPhone(undefined)).toBeNull();
  expect(cleanPhone('call me')).toBeNull();
  expect(cleanPhone('12345')).toBeNull();
  expect(showPhone('+919876543210')).toBe('+91 98765 43210');
  expect(showPhone('04842123456')).toBe('04842123456');
  expect(showPhone(undefined)).toBe('');
});

test('names match whatever the case and spaces', () => {
  expect(nameKey('  Raju   Fish ')).toBe('raju fish');
  expect(findCustomer([{ id: 'c1', name: 'RAJU' }], 'raju ')).toEqual({ id: 'c1', name: 'RAJU' });
  expect(findCustomer([], 'Raju')).toBeNull();
});

const credit = [
  { date: '2026-12-01', type: 'sale', product: 'chicken', birds: 1, kg: 2, amount: 300, mode: 'credit', customer: 'Customer A', id: 'a1' },
  { date: '2026-12-01', type: 'credit_old', amount: 1000, customer: 'Customer B', id: 'b1' },
  { date: '2026-12-02', type: 'credit_paid', amount: 100, mode: 'gpay', customer: 'Customer A', id: 'a2' },
  { date: '2026-12-02', type: 'sale', product: 'meat', kg: 1, amount: 460, mode: 'credit', customer: 'Customer C', id: 'c1' },
  { date: '2026-12-03', type: 'credit_paid', amount: 600, mode: 'cash', customer: 'Customer C', id: 'c2' },
];

test("each customer's credit, line by line, with what they owe after each line", () => {
  const { creditHistory } = computeLedger(credit);
  expect(creditHistory['Customer A']).toEqual([
    { id: 'a1', date: '2026-12-01', type: 'sale', product: 'chicken', amount: 300, mode: 'credit', balance: 300 },
    { id: 'a2', date: '2026-12-02', type: 'credit_paid', product: null, amount: 100, mode: 'gpay', balance: 200 },
  ]);
  // Paid more than these records say: the rest settles credit from before, so nothing is owed.
  expect(creditHistory['Customer C'].map((h) => h.balance)).toEqual([460, 0]);
});

test('the Credit list: who owes first (most first), then everyone else by name, each with a saved number if any', () => {
  const ledger = computeLedger(credit);
  const saved = [{ id: 's1', name: 'customer a', phone: '+919876543210' }, { id: 's2', name: 'Aaron', phone: '+919800000000' }];
  const { owing, rest } = creditCustomers(ledger, saved);
  expect(owing.map((r) => [r.name, r.balance, r.saved?.id ?? null])).toEqual([['Customer B', 1000, null], ['Customer A', 200, 's1']]);
  expect(rest.map((r) => [r.name, r.balance, r.history.length])).toEqual([['Aaron', 0, 0], ['Customer C', 0, 2]]);
});

test('contacts picked from the phone: new ones are added, a credit name is joined, a changed number is updated', () => {
  const saved = [{ id: 's1', name: 'Customer A', phone: '+919876543210' }, { id: 's2', name: 'Customer D', phone: '+919811111111' }];
  const picked = [
    { name: ['customer b'], tel: ['98000 00000'] },           // matches a credit name: saved under that spelling
    { name: ['New Person'], tel: ['bad', '+91 97000 00000'] }, // the first usable number
    { name: ['CUSTOMER A'], tel: ['98765 43210'] },           // same number: nothing to do
    { name: ['Customer D'], tel: ['9822222222'] },            // new number
    { name: [''], tel: ['9833333333'] },                      // no name: skipped
    { name: ['No Number'], tel: [] },                         // no number: skipped
    { name: ['New Person'], tel: ['9844444444'] },            // picked twice: the first is kept
    {},
  ];
  expect(contactSaves(picked, saved, ['Customer A', 'Customer B'])).toEqual([
    { id: null, fields: { name: 'Customer B', phone: '+919800000000' } },
    { id: null, fields: { name: 'New Person', phone: '+919700000000' } },
    { id: 's2', fields: { phone: '+919822222222' } },
  ]);
});

test('the phone contact list opens only where the browser has it (Chrome on Android)', async () => {
  expect(canPickContacts()).toBe(false);
  const select = vi.fn(async () => [{ name: ['A'], tel: ['9876543210'] }]);
  vi.stubGlobal('navigator', { contacts: { select } });
  vi.stubGlobal('window', { ContactsManager: function ContactsManager() {} });
  expect(canPickContacts()).toBe(true);
  expect(await pickContacts(true)).toEqual([{ name: ['A'], tel: ['9876543210'] }]);
  expect(select).toHaveBeenCalledWith(['name', 'tel'], { multiple: true });
  select.mockRejectedValueOnce(new Error('cancelled'));
  expect(await pickContacts(false)).toEqual([]);
});

test('the reminder is short, in the app language, with the UPI ID when saved; the WhatsApp link carries it', () => {
  const shop = "St. Joseph's Chicken Stall";
  expect(reminderText(makeT('en'), { shop, name: 'Customer A', amount: 1250, upiId: '' })).toBe("Customer A, balance to pay: ₹1,250. St. Joseph's Chicken Stall");
  expect(reminderText(makeT('en'), { shop, name: 'Customer A', amount: 1250, upiId: 'shop@okaxis' })).toBe(
    "Customer A, balance to pay: ₹1,250. St. Joseph's Chicken Stall\nUPI: shop@okaxis",
  );
  const ml = reminderText(makeT('ml'), { shop: 'Stall', name: 'Customer A', amount: 1250, upiId: 'shop@okaxis' });
  expect(ml).toContain('തരാനുള്ള ബാക്കി: ₹1,250');
  expect(ml).toContain('UPI: shop@okaxis');
  expect(whatsappLink('+919876543210', 'a b&c')).toBe('https://wa.me/919876543210?text=a%20b%26c');
  expect(longDay('2026-12-11', 'en')).toBe('11 December 2026');
  expect(longDay('2026-12-11', 'ml')).toContain('2026');
});

test('an entry shows the time it was saved; imported pages and entries without a time show none', () => {
  const at = new Date(2026, 11, 11, 19, 42).toISOString();
  expect(entryTime({ createdAt: at })).toBe('7:42 pm');
  expect(entryTime({ createdAt: at, source: 'csv' })).toBeNull();
  expect(entryTime({ createdAt: null })).toBeNull();
  expect(entryTime({ createdAt: 'not a time' })).toBeNull();
  expect(entryTime(undefined)).toBeNull();
});

test('dates show short, with the year only when it is not this year', () => {
  const now = new Date(2026, 11, 11);
  expect(showDate('2026-12-01', now)).toBe('1 Dec');
  expect(showDate('2025-12-01', now)).toBe('1 Dec 2025');
});
