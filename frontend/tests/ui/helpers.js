// Shared by the screen tests: an in-memory store, a fixed day, and lookups by label.
import { vi, beforeEach, afterEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

export const TODAY = '2026-01-01';

// Same calls as src/data/firestore.js and src/data/api.js, kept in memory.
export function fakeStore(initial, savedSettings = {}, savedCustomers = []) {
  let entries = initial.map((e, i) => ({ id: `e${i + 1}`, createdAt: `${TODAY}T0${i}:00:00Z`, date: TODAY, ...e }));
  const listeners = new Set();
  const emit = () => listeners.forEach((l) => l([...entries]));
  let saved = { ...savedSettings };
  const settingsListeners = new Set();
  let people = savedCustomers.map((c, i) => ({ id: `c${i + 1}`, ...c }));
  const customerListeners = new Set();
  const emitCustomers = () => customerListeners.forEach((l) => l([...people]));
  return {
    configured: true,
    all: () => entries,
    subscribe: (onEntries) => {
      listeners.add(onEntries);
      onEntries([...entries]);
      return () => listeners.delete(onEntries);
    },
    addEntry: vi.fn(async (e) => { entries = [...entries, { id: `e${entries.length + 1}`, createdAt: new Date().toISOString(), ...e }]; emit(); }),
    updateEntry: vi.fn(async (id, f) => { entries = entries.map((e) => (e.id === id ? { ...e, ...f } : e)); emit(); }),
    deleteEntry: vi.fn(async (id) => { entries = entries.filter((e) => e.id !== id); emit(); }),
    importEntries: vi.fn(async (list) => list.length),
    settings: () => saved,
    subscribeSettings: (onSettings) => {
      settingsListeners.add(onSettings);
      onSettings({ ...saved });
      return () => settingsListeners.delete(onSettings);
    },
    saveSettings: vi.fn(async (fields) => { saved = { ...saved, ...fields }; settingsListeners.forEach((l) => l({ ...saved })); }),
    customers: () => people,
    subscribeCustomers: (onCustomers) => {
      customerListeners.add(onCustomers);
      onCustomers([...people]);
      return () => customerListeners.delete(onCustomers);
    },
    saveCustomer: vi.fn(async (id, f) => {
      people = id ? people.map((c) => (c.id === id ? { ...c, ...f } : c)) : [...people, { id: `c${people.length + 1}`, ...f }];
      emitCustomers();
    }),
    deleteCustomer: vi.fn(async (id) => { people = people.filter((c) => c.id !== id); emitCustomers(); }),
  };
}

// A morning with stock and cash in, and today's chicken rate already set.
export const morning = [
  { type: 'opening', amount: 1000 },
  { type: 'opening', product: 'chicken', birds: 10, kg: 20 },
  { type: 'rate', product: 'chicken', amount: 160 },
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 0, 1, 10, 0));
  localStorage.setItem('lang', 'en');
});
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

export const user = () => userEvent.setup();
export const labelled = (text) => screen.getByText(text, { selector: 'label' });
// The 1 2 3 buttons, found by their text (the label around them gives the first one a longer name).
export const pick = (label, n) => within(labelled(label)).getByText(String(n), { selector: 'button' });
export const strip = () => within(document.querySelector('.strip'));
