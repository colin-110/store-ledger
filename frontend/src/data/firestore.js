// The Firestore adapter: how entries are stored today.
// It does exactly what src/data/api.js does, for the same calls (see docs/backend.md).
import { initializeApp } from 'firebase/app';
import {
  addDoc, collection, deleteDoc, doc, initializeFirestore, onSnapshot, persistentLocalCache,
  persistentMultipleTabManager, serverTimestamp, setDoc, updateDoc, writeBatch,
} from 'firebase/firestore';

// These values come from the Firebase console (Project settings → Your apps → Web app).
// They are not secrets, but they ship inside the site, so keep the site's address private (see firestore.rules).
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const configured = Boolean(config.apiKey && config.projectId);
// The local cache keeps entries on the phone when the signal drops and sends them when it is back.
const db = configured
  ? initializeFirestore(initializeApp(config), { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
  : null;
const entries = () => collection(db, 'entries');

// Calls onEntries with every entry now and after every change. Returns a function that stops listening.
export function subscribe(onEntries, onError) {
  return onSnapshot(
    entries(),
    (snap) =>
      onEntries(
        snap.docs.map((d) => {
          // 'estimate': an entry saved offline already has a time, so the order within the day is right.
          const data = d.data({ serverTimestamps: 'estimate' });
          return { id: d.id, ...data, createdAt: data.createdAt?.toDate?.().toISOString() ?? null };
        })
      ),
    (err) => onError(err.code ?? err.message)
  );
}

// Not awaited by the screens: with no signal Firestore keeps the entry on the phone and sends it later.
export const addEntry = (entry) => addDoc(entries(), { ...entry, createdAt: serverTimestamp() });
export const updateEntry = (id, fields) => updateDoc(doc(db, 'entries', id), fields);
export const deleteEntry = (id) => deleteDoc(doc(db, 'entries', id));

// Many entries at once (Settings → Import). Firestore takes at most 500 writes in one batch.
export async function importEntries(list) {
  for (let i = 0; i < list.length; i += 400) {
    const batch = writeBatch(db);
    for (const e of list.slice(i, i + 400)) batch.set(doc(entries()), { ...e, createdAt: serverTimestamp() });
    await batch.commit();
  }
  return list.length;
}

// The shop settings Alex changes on the Settings screen: one document, settings/shop.
// Calls onSettings with what is saved ({} before anything is) now and after every change.
export function subscribeSettings(onSettings, onError) {
  return onSnapshot(doc(db, 'settings', 'shop'), (snap) => onSettings(snap.data() ?? {}), (err) => onError(err.code ?? err.message));
}
export const saveSettings = (fields) => setDoc(doc(db, 'settings', 'shop'), fields, { merge: true });

// Credit customers' names and phone numbers (Credit list → a customer → number; or Sync from contacts).
// Calls onCustomers with every saved customer now and after every change.
const customers = () => collection(db, 'customers');
export function subscribeCustomers(onCustomers, onError) {
  return onSnapshot(customers(), (snap) => onCustomers(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), (err) => onError(err.code ?? err.message));
}
// id null: a new customer. Otherwise only the fields given change.
export const saveCustomer = (id, fields) =>
  id ? updateDoc(doc(db, 'customers', id), fields) : addDoc(customers(), { ...fields, createdAt: serverTimestamp() });
export const deleteCustomer = (id) => deleteDoc(doc(db, 'customers', id));
