// The one module the screens use to read and write entries.
// Today it is Firestore. To use your own backend, set VITE_DATA_BACKEND=api (see src/data/api.js and docs/backend.md);
// no screen needs to change.
//
// Every backend offers the same calls:
//   configured                      true when its settings are filled in
//   subscribe(onEntries, onError)   calls onEntries(list) now and after every change; returns stop()
//   addEntry(entry)                 entry: the fields in docs/backend.md, plus source ('app' or 'csv')
//   updateEntry(id, fields)
//   deleteEntry(id)
//   importEntries(list)             many at once; resolves to how many were saved
//   subscribeSettings, saveSettings the shop settings (see docs/backend.md)
//   subscribeCustomers(onList, onError), saveCustomer(id, fields), deleteCustomer(id)
//                                   credit customers' names and phone numbers; id null adds one
import * as firestore from './firestore.js';
import * as api from './api.js';

export const store = import.meta.env.VITE_DATA_BACKEND === 'api' ? api : firestore;

// An entry as the ledger needs it: createdAt (ISO time) becomes "order", which sorts the day's entries.
export const withOrder = (e) => ({ ...e, order: e.createdAt ? Date.parse(e.createdAt) : null });

// An entry ready to save: no id (the backend makes one), no order (worked out when reading).
export const forSaving = ({ id, order, line, ...entry }, source) => ({ ...entry, ...(line ? { line } : {}), source });
