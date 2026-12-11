// A small stand-in for a real backend, answering the endpoints in docs/backend.md from memory.
// The browser tests build the site with VITE_DATA_BACKEND=api pointing here.
// Test-only extras: POST /__reset { entries, settings, customers } replaces everything; GET /__log lists the writes.
import { createServer } from 'node:http';

const PORT = Number(process.env.PORT ?? 4010);
let entries = [];
let settings = {};
let customers = [];
let log = [];
let next = 1;

const stamp = (e) => ({ id: `e${next++}`, createdAt: new Date(Date.now() + next).toISOString(), ...e });

function reply(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(status === 204 ? '' : JSON.stringify(data));
}

createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  const data = body ? JSON.parse(body) : undefined;
  const path = new URL(req.url, 'http://x').pathname;
  const m = req.method;
  if (m !== 'GET' && m !== 'OPTIONS' && !path.startsWith('/__')) log.push({ method: m, path, body: data });

  if (m === 'OPTIONS') return reply(res, 204);
  if (m === 'POST' && path === '/__reset') {
    entries = (data?.entries ?? []).map(stamp);
    settings = data?.settings ?? {};
    customers = (data?.customers ?? []).map((c) => ({ id: `c${next++}`, ...c }));
    log = [];
    return reply(res, 200, { ok: true });
  }
  if (m === 'GET' && path === '/__log') return reply(res, 200, log);
  if (m === 'GET' && path === '/entries') return reply(res, 200, entries);
  if (m === 'POST' && path === '/entries') {
    const e = stamp(data);
    entries.push(e);
    return reply(res, 201, e);
  }
  if (m === 'POST' && path === '/entries/import') {
    entries.push(...data.entries.map(stamp));
    return reply(res, 201, { count: data.entries.length });
  }
  if (m === 'GET' && path === '/settings') return reply(res, 200, settings);
  if (m === 'PUT' && path === '/settings') {
    settings = { ...settings, ...data };
    return reply(res, 200, settings);
  }
  if (m === 'GET' && path === '/customers') return reply(res, 200, customers);
  if (m === 'POST' && path === '/customers') {
    const c = { id: `c${next++}`, ...data };
    customers.push(c);
    return reply(res, 201, c);
  }
  const cid = decodeURIComponent(path.match(/^\/customers\/(.+)$/)?.[1] ?? '');
  if (cid) {
    const c = customers.find((x) => x.id === cid);
    if (!c) return reply(res, 404, { detail: 'not found' });
    if (m === 'PATCH') return reply(res, 200, Object.assign(c, data));
    if (m === 'DELETE') {
      customers = customers.filter((x) => x !== c);
      return reply(res, 204);
    }
  }
  const id = decodeURIComponent(path.match(/^\/entries\/(.+)$/)?.[1] ?? '');
  const i = entries.findIndex((e) => e.id === id);
  if (!id || i < 0) return reply(res, 404, { detail: 'not found' });
  if (m === 'PATCH') return reply(res, 200, Object.assign(entries[i], data));
  if (m === 'DELETE') {
    entries.splice(i, 1);
    return reply(res, 204);
  }
  return reply(res, 405, { detail: 'method not allowed' });
}).listen(PORT, () => console.log(`fake backend on http://localhost:${PORT}`));
