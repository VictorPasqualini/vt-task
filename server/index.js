import './env.js';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { db } from './db.js';
import {
  closeSession, hashPassword, openSession, readCookie, sessionCookie, sessionUser, verifyPassword,
} from './auth.js';
import {
  HttpError, createTask, deleteArea, deleteGoal, deleteTask, publicUser, reorderAreas, saveArea, saveGoal, setDone, setMissed, state, updateTask,
} from './model.js';
import { startScheduler } from './scheduler.js';
import { isTime } from './time.js';
import { normalizePhone, sendWhatsApp } from './whatsapp.js';

const PORT = Number(process.env.PORT || 3333);
const SECURE_COOKIE = process.env.SECURE_COOKIE === '1';
// On a public server, close sign-up once your own account exists.
const SIGNUP_OPEN = process.env.SIGNUP !== 'closed';
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const DIST = resolve('web/dist');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

const routes = [];
const route = (method, pattern, handler, open = false) => {
  const keys = [];
  const regex = new RegExp(`^${pattern.replace(/:(\w+)/g, (_, key) => (keys.push(key), '([^/]+)'))}$`);
  routes.push({ method, regex, keys, handler, open });
};

/* ---------- auth ---------- */

function clientIp(req) {
  // Behind Caddy the socket is the proxy, which writes the real client as the last hop.
  const forwarded = TRUST_PROXY ? String(req.headers['x-forwarded-for'] ?? '').split(',').pop().trim() : '';
  return forwarded || req.socket.remoteAddress;
}

// Failed logins per client address. Kept in memory on purpose: a restart forgiving everyone is fine here.
const failures = new Map();
const MAX_FAILURES = 10;
const LOCK_MS = 15 * 60_000;

function checkFailures(ip) {
  const entry = failures.get(ip);
  if (entry && Date.now() - entry.since > LOCK_MS) failures.delete(ip);
  else if (entry && entry.count >= MAX_FAILURES) throw new HttpError(429, 'Muitas tentativas. Espere 15 minutos e tente de novo.');
}

function recordFailure(ip) {
  if (failures.size > 10_000) {
    for (const [key, entry] of failures) if (Date.now() - entry.since > LOCK_MS) failures.delete(key);
  }
  const entry = failures.get(ip) ?? { count: 0, since: Date.now() };
  entry.count++;
  failures.set(ip, entry);
}

route('POST', '/api/auth/register', async ({ body, res }) => {
  if (!SIGNUP_OPEN) throw new HttpError(403, 'O cadastro está fechado neste servidor.');
  const name = String(body.name ?? '').trim();
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  if (name.length < 2) throw new HttpError(400, 'Como devemos te chamar?');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, 'E-mail inválido.');
  if (password.length < 8) throw new HttpError(400, 'A senha precisa de pelo menos 8 caracteres.');
  const phone = body.phone ? normalizePhone(body.phone) : null;
  if (body.phone && !phone) throw new HttpError(400, 'WhatsApp inválido. Use DDD + número.');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw new HttpError(409, 'Já existe uma conta com esse e-mail.');
  const key = String(body.callmebot_key ?? '').trim() || null;
  const { lastInsertRowid } = db
    .prepare('INSERT INTO users (name, email, password_hash, phone, callmebot_key, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(name, email, await hashPassword(password), phone, key, Date.now());
  res.setHeader('Set-Cookie', sessionCookie(openSession(Number(lastInsertRowid)), SECURE_COOKIE));
  return state(db.prepare('SELECT * FROM users WHERE id = ?').get(lastInsertRowid));
}, true);

route('POST', '/api/auth/login', async ({ req, body, res }) => {
  const ip = clientIp(req);
  checkFailures(ip);
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(body.email ?? '').trim().toLowerCase());
  if (!user || !(await verifyPassword(String(body.password ?? ''), user.password_hash))) {
    recordFailure(ip);
    throw new HttpError(401, 'E-mail ou senha incorretos.');
  }
  failures.delete(ip);
  res.setHeader('Set-Cookie', sessionCookie(openSession(user.id), SECURE_COOKIE));
  return state(user);
}, true);

route('POST', '/api/auth/logout', ({ req, res }) => {
  closeSession(readCookie(req.headers.cookie, 'sid'));
  res.setHeader('Set-Cookie', sessionCookie(null, SECURE_COOKIE));
  return { ok: true };
}, true);

/* ---------- account ---------- */

route('GET', '/api/state', ({ user }) => state(user));

route('PATCH', '/api/me', ({ user, body }) => {
  const next = { ...user };
  if ('name' in body) {
    next.name = String(body.name ?? '').trim();
    if (next.name.length < 2) throw new HttpError(400, 'Nome muito curto.');
  }
  if ('phone' in body) {
    next.phone = body.phone ? normalizePhone(body.phone) : null;
    if (body.phone && !next.phone) throw new HttpError(400, 'WhatsApp inválido. Use DDD + número.');
  }
  if ('callmebot_key' in body) next.callmebot_key = String(body.callmebot_key ?? '').trim() || null;
  if ('notify_enabled' in body) next.notify_enabled = body.notify_enabled ? 1 : 0;
  if ('notify_lead' in body) {
    next.notify_lead = Number(body.notify_lead);
    if (![5, 10, 15, 30, 60].includes(next.notify_lead)) throw new HttpError(400, 'Antecedência inválida.');
  }
  if ('allday_time' in body) {
    next.allday_time = body.allday_time || null;
    if (next.allday_time && !isTime(next.allday_time)) throw new HttpError(400, 'Horário inválido.');
  }
  db.prepare(
    'UPDATE users SET name = ?, phone = ?, callmebot_key = ?, notify_enabled = ?, notify_lead = ?, allday_time = ? WHERE id = ?',
  ).run(next.name, next.phone, next.callmebot_key, next.notify_enabled, next.notify_lead, next.allday_time, user.id);
  return state(db.prepare('SELECT * FROM users WHERE id = ?').get(user.id));
});

route('POST', '/api/me/whatsapp-test', async ({ user }) => {
  if (!user.phone || !user.callmebot_key) throw new HttpError(400, 'Salve o número e a chave do CallMeBot antes de testar.');
  try {
    await sendWhatsApp(
      { phone: user.phone, apikey: user.callmebot_key },
      `✅ Alertas do vt task ativos. Você vai receber um aviso ${user.notify_lead} min antes de cada atividade.`,
    );
  } catch (error) {
    throw new HttpError(502, `CallMeBot recusou: ${error.message}`);
  }
  return { ok: true };
});

/* ---------- areas, goals, tasks ---------- */

route('POST', '/api/areas', ({ user, body }) => (saveArea(user.id, body), state(user)));
route('POST', '/api/areas/order', ({ user, body }) => (reorderAreas(user.id, body.ids), state(user)));
route('PATCH', '/api/areas/:id', ({ user, body, params }) => (saveArea(user.id, body, params.id), state(user)));
route('DELETE', '/api/areas/:id', ({ user, params }) => (deleteArea(user.id, params.id), state(user)));

route('POST', '/api/goals', ({ user, body }) => (saveGoal(user.id, body), state(user)));
route('PATCH', '/api/goals/:id', ({ user, body, params }) => (saveGoal(user.id, body, params.id), state(user)));
route('DELETE', '/api/goals/:id', ({ user, params }) => (deleteGoal(user.id, params.id), state(user)));

route('POST', '/api/tasks', ({ user, body }) => ({ created: createTask(user.id, body), ...state(user) }));
route('PATCH', '/api/tasks/:id', ({ user, body, params }) => (updateTask(user.id, params.id, body), state(user)));
route('DELETE', '/api/tasks/:id', ({ user, params, query }) => (deleteTask(user.id, params.id, query.get('scope')), state(user)));
route('POST', '/api/tasks/:id/complete', ({ user, params }) => ({ event: setDone(user.id, params.id, true), ...state(user) }));
route('POST', '/api/tasks/:id/reopen', ({ user, params }) => ({ event: setDone(user.id, params.id, false), ...state(user) }));
route('POST', '/api/tasks/:id/miss', ({ user, params }) => (setMissed(user.id, params.id), state(user)));

/* ---------- plumbing ---------- */

async function readBody(req) {
  if (req.method === 'GET' || req.method === 'DELETE') return {};
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 100_000) throw new HttpError(413, 'Requisição grande demais.');
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'JSON inválido.');
  }
}

function send(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

async function api(req, res, url) {
  const match = routes
    .map((r) => ({ r, m: r.method === req.method && url.pathname.match(r.regex) }))
    .find((x) => x.m);
  if (!match) return send(res, 404, { error: 'Rota não encontrada.' });
  const { r, m } = match;
  const user = sessionUser(readCookie(req.headers.cookie, 'sid'));
  if (!r.open && !user) return send(res, 401, { error: 'Sessão expirada. Entre novamente.' });
  const params = Object.fromEntries(r.keys.map((key, i) => [key, decodeURIComponent(m[i + 1])]));
  const body = await readBody(req);
  const out = await r.handler({ req, res, user, body, params, query: url.searchParams });
  send(res, 200, out ?? { ok: true });
}

async function staticFile(res, pathname) {
  const target = normalize(join(DIST, decodeURIComponent(pathname)));
  const safe = target.startsWith(DIST) ? target : DIST;
  let file = safe;
  try {
    if (!(await stat(file)).isFile()) file = join(DIST, 'index.html');
  } catch {
    file = join(DIST, 'index.html');
  }
  try {
    const data = await readFile(file);
    const immutable = file.includes(`${join(DIST, 'assets')}`);
    res.writeHead(200, {
      'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    res.end(data);
  } catch {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Interface não compilada. Rode "npm run build" ou use "npm run dev".');
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) await api(req, res, url);
    else await staticFile(res, url.pathname);
  } catch (error) {
    if (error instanceof HttpError) return send(res, error.status, { error: error.message });
    console.error(error);
    send(res, 500, { error: 'Algo deu errado do nosso lado. Tente de novo.' });
  }
});

// Proxies (Vite, Caddy) reuse idle connections; Node closes them after 5 s by default, so the next
// request on a reused socket dies with ECONNRESET. Keep them open longer than any proxy does.
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

// One bad request must not take the whole server (and the WhatsApp scheduler) down.
process.on('uncaughtException', (error) => console.error('[fatal] uncaughtException:', error));
process.on('unhandledRejection', (error) => console.error('[fatal] unhandledRejection:', error));
server.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE' ? `Porta ${PORT} já está em uso. Feche a outra instância do vt task.` : error);
  process.exit(1);
});

server.listen(PORT, () => {
  console.log(`vt task rodando em http://localhost:${PORT} (fuso ${process.env.TZ})`);
  startScheduler();
});
