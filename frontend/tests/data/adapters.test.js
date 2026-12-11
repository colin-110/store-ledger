// Both storage adapters must offer the same calls, so the screens work with either.
import { test, expect } from 'vitest';
import * as firestore from '../../src/data/firestore.js';
import * as api from '../../src/data/api.js';

const CALLS = ['configured', 'subscribe', 'addEntry', 'updateEntry', 'deleteEntry', 'importEntries', 'subscribeSettings', 'saveSettings', 'subscribeCustomers', 'saveCustomer', 'deleteCustomer'];

test('Firestore and the REST adapter offer the same calls', () => {
  for (const name of CALLS) {
    expect(name in firestore, `firestore.${name}`).toBe(true);
    expect(name in api, `api.${name}`).toBe(true);
    expect(typeof firestore[name]).toBe(typeof api[name]);
  }
});
