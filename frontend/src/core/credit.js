// Credit customers: their saved phone numbers, matching phone contacts to credit names,
// and the reminder sent over WhatsApp or SMS. No React, no database.
import { rupees } from './format.js';

// Names match whatever the case or extra spaces: "raju " and "Raju" are the same person.
export const nameKey = (name) => String(name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

// A typed or picked number, made ready to save: "+919876543210".
// A 10-digit Indian mobile gets +91; "098765 43210" and "91 98765 43210" too.
// Returns null when it is not a phone number.
export function cleanPhone(typed) {
  const s = String(typed ?? '').replace(/[\s\-().]/g, '');
  if (/^\+\d{6,15}$/.test(s)) return s;
  if (/^0?[6-9]\d{9}$/.test(s)) return `+91${s.slice(-10)}`;
  if (/^91[6-9]\d{9}$/.test(s)) return `+${s}`;
  if (/^\d{6,15}$/.test(s)) return s; // a landline or a number from elsewhere: kept as typed
  return null;
}

// "+919876543210" shows as "+91 98765 43210".
export const showPhone = (phone) => {
  const m = /^\+91(\d{5})(\d{5})$/.exec(phone ?? '');
  return m ? `+91 ${m[1]} ${m[2]}` : phone ?? '';
};

export const findCustomer = (customers, name) => customers.find((c) => nameKey(c.name) === nameKey(name)) ?? null;

// Everyone on the Credit list: each name in the credit entries, and each saved customer.
// Those who owe come first (most first); then the rest, by name.
export function creditCustomers(ledger, customers) {
  const list = Object.entries(ledger.creditHistory).map(([name, history]) => (
    { name, balance: history.at(-1).balance, history, saved: findCustomer(customers, name) }
  ));
  for (const c of customers)
    if (!list.some((r) => nameKey(r.name) === nameKey(c.name))) list.push({ name: c.name, balance: 0, history: [], saved: c });
  const owing = list.filter((r) => r.balance > 0).sort((a, b) => b.balance - a.balance);
  const rest = list.filter((r) => r.balance <= 0).sort((a, b) => a.name.localeCompare(b.name));
  return { owing, rest };
}

// Contacts picked from the phone become saves: a new customer, or a new number for one already saved.
// A contact whose name matches a credit name (any case) is saved under that credit name, so it joins it.
// picked: what the phone's contact picker gives, [{ name: ['Raju'], tel: ['98765 43210'] }, ...]
// Returns [{ id, fields }]: id null for a new customer. Contacts without a name or a usable number are skipped.
export function contactSaves(picked, customers, creditNames) {
  const saves = [];
  const seen = new Set();
  for (const contact of picked) {
    const name = (contact.name ?? []).map((n) => String(n).trim().replace(/\s+/g, ' ')).find(Boolean);
    const phone = (contact.tel ?? []).map(cleanPhone).find(Boolean);
    if (!name || !phone || seen.has(nameKey(name))) continue;
    seen.add(nameKey(name));
    const saved = findCustomer(customers, name);
    if (saved) {
      if (saved.phone !== phone) saves.push({ id: saved.id, fields: { phone } });
      continue;
    }
    const creditName = creditNames.find((n) => nameKey(n) === nameKey(name));
    saves.push({ id: null, fields: { name: (creditName ?? name).slice(0, 200), phone } });
  }
  return saves;
}

// The phone's contact list can be opened only in Chrome on Android (the Contact Picker).
export const canPickContacts = () =>
  typeof navigator !== 'undefined' && 'contacts' in navigator && typeof window !== 'undefined' && 'ContactsManager' in window;

// Opens the phone's contacts; resolves to the ones picked ([] when cancelled).
export async function pickContacts(multiple) {
  try {
    return await navigator.contacts.select(['name', 'tel'], { multiple });
  } catch {
    return [];
  }
}

// The reminder text, short, in the app's language: who, how much is left to pay, and Alex's UPI ID if he saved one.
export function reminderText(t, { shop, name, amount, upiId }) {
  const text = t('reminder').replace('{name}', name).replace('{shop}', shop).replace('{amount}', rupees(amount));
  return upiId ? `${text}\n${t('upiLine').replace('{upi}', upiId)}` : text;
}

// "11 December 2026" (Malayalam month names in Malayalam), for the reminder photo.
export const longDay = (date, lang) =>
  new Date(`${date}T12:00:00`).toLocaleDateString(lang === 'ml' ? 'ml-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

// A link that opens the customer's WhatsApp chat with the message written; Alex taps Send there.
export const whatsappLink = (phone, text) => `https://wa.me/${phone.replace(/^\+/, '')}?text=${encodeURIComponent(text)}`;

// The time an entry was saved, "7:42 pm". Imported pages (source csv) have no real time: they show none.
export function entryTime(raw) {
  if (!raw?.createdAt || raw.source === 'csv') return null;
  const d = new Date(raw.createdAt);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
}

// "11 Dec" for a date on this year's pages, "11 Dec 2025" for an older one.
export function showDate(date, now = new Date()) {
  const d = new Date(`${date}T12:00:00`);
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}
