// Tests for src/data/api.js, the REST adapter, with a fake server in place of fetch.
// These are the requests a backend (see docs/backend.md) has to answer.
import { test, expect, vi, beforeEach, afterEach } from 'vitest';

let calls;
let entries;
let settings;
let customers;

// A tiny in-memory server answering the same endpoints as docs/backend.md.
function fakeServer(url, { method = 'GET', body } = {}) {
  const path = url.replace('https://shop.test/api', '');
  calls.push({ method, path, body: body ? JSON.parse(body) : undefined });
  const reply = (status, data) => Promise.resolve({ ok: status < 400, status, json: async () => data, text: async () => JSON.stringify(data ?? '') });
  if (method === 'GET' && path === '/entries') return reply(200, entries);
  if (method === 'GET' && path === '/settings') return reply(200, settings);
  if (method === 'GET' && path === '/customers') return reply(200, customers);
  if (method === 'POST' && path === '/customers') {
    const c = { id: `c${customers.length + 1}`, ...JSON.parse(body) };
    customers.push(c);
    return reply(201, c);
  }
  if (path.startsWith('/customers/')) {
    const c = customers.find((x) => x.id === decodeURIComponent(path.split('/')[2]));
    if (!c) return reply(404, { detail: 'not found' });
    if (method === 'PATCH') return reply(200, Object.assign(c, JSON.parse(body)));
    customers = customers.filter((x) => x !== c);
    return reply(204, null);
  }
  if (method === 'PUT' && path === '/settings') { settings = { ...settings, ...JSON.parse(body) }; return reply(200, settings); }
  if (method === 'POST' && path === '/entries') {
    const e = { id: `e${entries.length + 1}`, createdAt: '2026-01-01T10:00:00Z', ...JSON.parse(body) };
    entries.push(e);
    return reply(201, e);
  }
  if (method === 'POST' && path === '/entries/import') {
    const list = JSON.parse(body).entries;
    entries.push(...list);
    return reply(201, { count: list.length });
  }
  const id = decodeURIComponent(path.split('/')[2] ?? '');
  const i = entries.findIndex((e) => e.id === id);
  if (i < 0) return reply(404, { detail: 'not found' });
  if (method === 'PATCH') return reply(200, Object.assign(entries[i], JSON.parse(body)));
  if (method === 'DELETE') { entries.splice(i, 1); return reply(204, null); }
  return reply(405, null);
}

let api;
beforeEach(async () => {
  calls = [];
  settings = {};
  customers = [];
  entries = [{ id: 'a', date: '2026-01-01', type: 'opening', amount: 100, createdAt: '2026-01-01T06:00:00Z' }];
  vi.stubEnv('VITE_API_URL', 'https://shop.test/api/');
  vi.stubGlobal('fetch', vi.fn(fakeServer));
  vi.useFakeTimers();
  vi.resetModules();
  api = await import('../../src/data/api.js');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test('configured from VITE_API_URL, trailing slash dropped', () => {
  expect(api.configured).toBe(true);
});

test('subscribe gets every entry now and again after each poll, until stopped', async () => {
  const seen = [];
  const stop = api.subscribe((list) => seen.push(list.length), () => {});
  await vi.advanceTimersByTimeAsync(0);
  expect(seen).toEqual([1]);
  entries.push({ id: 'b', date: '2026-01-01', type: 'payout', amount: 5 });
  await vi.advanceTimersByTimeAsync(api.POLL_MS);
  expect(seen).toEqual([1, 2]);
  stop();
  await vi.advanceTimersByTimeAsync(api.POLL_MS * 3);
  expect(seen).toEqual([1, 2]);
});

test('add, update and delete send the right requests and refresh the list', async () => {
  const seen = [];
  const stop = api.subscribe((list) => seen.push(list.map((e) => e.id)), () => {});
  await vi.advanceTimersByTimeAsync(0);

  await api.addEntry({ date: '2026-01-01', type: 'payout', amount: 700, label: 'Gokulam', source: 'app' });
  await api.updateEntry('a', { amount: 200 });
  await api.deleteEntry('e2');
  await vi.advanceTimersByTimeAsync(0);
  stop();

  const writes = calls.filter((c) => c.method !== 'GET');
  expect(writes).toEqual([
    { method: 'POST', path: '/entries', body: { date: '2026-01-01', type: 'payout', amount: 700, label: 'Gokulam', source: 'app' } },
    { method: 'PATCH', path: '/entries/a', body: { amount: 200 } },
    { method: 'DELETE', path: '/entries/e2', body: undefined },
  ]);
  expect(entries).toEqual([expect.objectContaining({ id: 'a', amount: 200 })]);
  expect(seen.at(-1)).toEqual(['a']);
});

test('import sends all entries in one request and returns how many were saved', async () => {
  const n = await api.importEntries([{ date: '2026-01-01', type: 'payout', amount: 1 }, { date: '2026-01-01', type: 'payout', amount: 2 }]);
  expect(n).toBe(2);
  expect(calls[0]).toMatchObject({ method: 'POST', path: '/entries/import' });
});

test('a server error is passed to onError, and a failed write throws', async () => {
  const errors = [];
  fetch.mockImplementation(() => Promise.resolve({ ok: false, status: 500, text: async () => 'down' }));
  const stop = api.subscribe(() => {}, (msg) => errors.push(msg));
  await vi.advanceTimersByTimeAsync(0);
  stop();
  expect(errors).toEqual(['GET /entries: 500 down']);
  await expect(api.addEntry({ date: '2026-01-01', type: 'payout', amount: 1 })).rejects.toThrow('POST /entries: 500');
});

test('settings: read now and on every poll, saved with PUT, then read again', async () => {
  const seen = [];
  const stop = api.subscribeSettings((s) => seen.push(s), () => {});
  await vi.advanceTimersByTimeAsync(0);
  expect(seen).toEqual([{}]);
  await api.saveSettings({ shopName: 'Test Stall', maxBirdsPerSale: 5 });
  await vi.advanceTimersByTimeAsync(0);
  expect(calls.find((c) => c.method === 'PUT')).toEqual({ method: 'PUT', path: '/settings', body: { shopName: 'Test Stall', maxBirdsPerSale: 5 } });
  expect(seen.at(-1)).toEqual({ shopName: 'Test Stall', maxBirdsPerSale: 5 });
  stop();
  const n = seen.length;
  await vi.advanceTimersByTimeAsync(api.POLL_MS * 2);
  expect(seen).toHaveLength(n);
});

test('customers: listed now and on every poll; added with POST, changed with PATCH, removed with DELETE', async () => {
  const seen = [];
  const stop = api.subscribeCustomers((list) => seen.push(list), () => {});
  await vi.advanceTimersByTimeAsync(0);
  expect(seen).toEqual([[]]);
  await api.saveCustomer(null, { name: 'Customer A', phone: '+919876543210' });
  await vi.advanceTimersByTimeAsync(0);
  expect(seen.at(-1)).toEqual([{ id: 'c1', name: 'Customer A', phone: '+919876543210' }]);
  await api.saveCustomer('c1', { phone: '+919876500000' });
  await vi.advanceTimersByTimeAsync(0);
  expect(seen.at(-1)[0].phone).toBe('+919876500000');
  await api.deleteCustomer('c1');
  await vi.advanceTimersByTimeAsync(0);
  expect(seen.at(-1)).toEqual([]);
  expect(calls.filter((c) => c.method !== 'GET').map((c) => `${c.method} ${c.path}`)).toEqual(
    ['POST /customers', 'PATCH /customers/c1', 'DELETE /customers/c1'],
  );
  stop();
  const n = seen.length;
  await vi.advanceTimersByTimeAsync(api.POLL_MS * 2);
  expect(seen).toHaveLength(n);
});

test('customers: a server error is passed to onError', async () => {
  const errors = [];
  fetch.mockImplementation(() => Promise.resolve({ ok: false, status: 500, text: async () => 'down' }));
  const stop = api.subscribeCustomers(() => {}, (msg) => errors.push(msg));
  await vi.advanceTimersByTimeAsync(0);
  stop();
  expect(errors).toEqual(['GET /customers: 500 down']);
});
