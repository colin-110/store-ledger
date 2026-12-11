// The REST adapter: for a backend of your own (FastAPI or anything else) instead of Firestore.
// Turn it on with VITE_DATA_BACKEND=api and VITE_API_URL=https://your-server in .env.local.
// The endpoints and the entry fields it expects are in docs/backend.md.

const base = (import.meta.env?.VITE_API_URL ?? '').replace(/\/$/, '');
export const configured = Boolean(base);

// How often the screens ask the server for changes. A server that can push (WebSocket, SSE) could replace this.
export const POLL_MS = 5000;

const listeners = new Set();
const settingsListeners = new Set();

async function call(method, path, body) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

// Fetch every entry and hand it to everyone listening.
async function refresh() {
  try {
    const list = await call('GET', '/entries');
    for (const l of listeners) l.onEntries(list);
  } catch (err) {
    for (const l of listeners) l.onError(err.message);
  }
}

// Calls onEntries with every entry now and every POLL_MS after. Returns a function that stops listening.
export function subscribe(onEntries, onError) {
  const l = { onEntries, onError };
  listeners.add(l);
  refresh();
  const timer = setInterval(refresh, POLL_MS);
  return () => {
    listeners.delete(l);
    clearInterval(timer);
  };
}

// After a write, fetch again so the screens show it straight away.
const thenRefresh = async (p) => {
  const out = await p;
  refresh();
  return out;
};

export const addEntry = (entry) => thenRefresh(call('POST', '/entries', entry));
export const updateEntry = (id, fields) => thenRefresh(call('PATCH', `/entries/${encodeURIComponent(id)}`, fields));
export const deleteEntry = (id) => thenRefresh(call('DELETE', `/entries/${encodeURIComponent(id)}`));
export const importEntries = async (list) => (await thenRefresh(call('POST', '/entries/import', { entries: list }))).count;

// The shop settings: GET /settings answers {} before anything is saved; PUT /settings saves the fields sent.
async function refreshSettings() {
  try {
    const saved = await call('GET', '/settings');
    for (const l of settingsListeners) l.onSettings(saved ?? {});
  } catch (err) {
    for (const l of settingsListeners) l.onError(err.message);
  }
}
export function subscribeSettings(onSettings, onError) {
  const l = { onSettings, onError };
  settingsListeners.add(l);
  refreshSettings();
  const timer = setInterval(refreshSettings, POLL_MS);
  return () => {
    settingsListeners.delete(l);
    clearInterval(timer);
  };
}
export const saveSettings = async (fields) => {
  const out = await call('PUT', '/settings', fields);
  refreshSettings();
  return out;
};

// Credit customers: GET /customers lists them; POST /customers adds one; PATCH and DELETE /customers/{id}.
const customerListeners = new Set();
async function refreshCustomers() {
  try {
    const list = await call('GET', '/customers');
    for (const l of customerListeners) l.onCustomers(list);
  } catch (err) {
    for (const l of customerListeners) l.onError(err.message);
  }
}
export function subscribeCustomers(onCustomers, onError) {
  const l = { onCustomers, onError };
  customerListeners.add(l);
  refreshCustomers();
  const timer = setInterval(refreshCustomers, POLL_MS);
  return () => {
    customerListeners.delete(l);
    clearInterval(timer);
  };
}
const thenRefreshCustomers = async (p) => {
  const out = await p;
  refreshCustomers();
  return out;
};
export const saveCustomer = (id, fields) =>
  thenRefreshCustomers(id ? call('PATCH', `/customers/${encodeURIComponent(id)}`, fields) : call('POST', '/customers', fields));
export const deleteCustomer = (id) => thenRefreshCustomers(call('DELETE', `/customers/${encodeURIComponent(id)}`));
