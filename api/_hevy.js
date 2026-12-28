/* Outils communs aux fonctions serveur. Rien n'est stocké côté serveur : les jetons vivent chiffrés dans un cookie illisible par la page. */
const { createCipheriv, createDecipheriv, createHash, randomBytes } = require('node:crypto');

const env = process.env;
const OAUTH = env.HEVY_OAUTH_BASE || 'https://hevy.com', API = env.HEVY_API_BASE || 'https://api.hevyapp.com';
const ready = () => !!(env.HEVY_CLIENT_ID && env.HEVY_CLIENT_SECRET && (env.SESSION_SECRET || '').length >= 32);
class Fail extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }

// ---------- Cookies ----------
const CHUNK = 3500, MAX = 4, MONTH = 2592000;
const origin = req => env.APP_URL ? env.APP_URL.replace(/\/$/, '') : `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers['x-forwarded-host'] || req.headers.host}`;
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(/; */).filter(Boolean).map(c => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)]; }));
function setCookie(req, res, name, value, age, open) {
  const old = res.getHeader('Set-Cookie') || [];
  res.setHeader('Set-Cookie', [...old, `${name}=${value}; Path=/; Max-Age=${age}; SameSite=Lax${open ? '' : '; HttpOnly'}${origin(req).startsWith('https') ? '; Secure' : ''}`]);
}
const key = () => createHash('sha256').update(env.SESSION_SECRET).digest();
function seal(o) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(), iv), b = Buffer.concat([c.update(JSON.stringify(o)), c.final()]); return Buffer.concat([iv, c.getAuthTag(), b]).toString('base64url'); }
function unseal(s) { try { const b = Buffer.from(s, 'base64url'), d = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()])); } catch { return null; } }
function saveSession(req, res, tok) {
  const v = seal(tok), had = cookies(req);
  if (v.length > CHUNK * MAX) throw new Fail(500, 'erreur');
  for (let i = 0; i < MAX; i++) { const part = v.slice(i * CHUNK, (i + 1) * CHUNK); if (part) setCookie(req, res, 'ff_s' + i, part, MONTH); else if (had['ff_s' + i]) setCookie(req, res, 'ff_s' + i, '', 0); }
  setCookie(req, res, 'ff_on', '1', MONTH, true); // simple témoin, lisible par la page, sans secret
}
function clearSession(req, res) { for (let i = 0; i < MAX; i++) setCookie(req, res, 'ff_s' + i, '', 0); setCookie(req, res, 'ff_on', '', 0, true); }

// ---------- Jetons ----------
async function token(params) {
  const r = await fetch(OAUTH + '/api/token', { method: 'POST', signal: AbortSignal.timeout(15000), body: new URLSearchParams({ ...params, client_id: env.HEVY_CLIENT_ID, client_secret: env.HEVY_CLIENT_SECRET }) });
  if (!r.ok) throw new Fail(r.status >= 500 ? 502 : 401, r.status >= 500 ? 'hevy' : 'session');
  const t = await r.json(); return { a: t.access_token, r: t.refresh_token, e: Date.now() + t.expires_in * 1000 };
}
// Renvoie un jeton valide. Un jeton de renouvellement ne sert qu'une fois : le nouveau part tout de suite dans le cookie.
async function access(req, res) {
  const c = cookies(req); let v = ''; for (let i = 0; i < MAX; i++) v += c['ff_s' + i] || '';
  let t = v && unseal(v); if (!t) { clearSession(req, res); throw new Fail(401, 'session'); }
  if (t.e < Date.now() + 120000) {
    try { t = await token({ grant_type: 'refresh_token', refresh_token: t.r }); } catch (e) { if (e.status === 401) clearSession(req, res); throw e; }
    saveSession(req, res, t);
  }
  return t.a;
}
async function hevy(tok, path, body) {
  const r = await fetch(API + path, { method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(20000), headers: { Authorization: 'Bearer ' + tok, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
  if (r.ok) return r.json().catch(() => ({}));
  throw new Fail(r.status === 429 ? 429 : r.status === 401 ? 401 : r.status === 403 ? 403 : r.status === 404 ? 404 : 502, { 429: 'limite', 401: 'session', 403: 'refus', 404: 'absent' }[r.status] || 'hevy');
}
// Toutes les pages d'une liste, quelques-unes à la fois.
async function pages(tok, path, field, size, max) {
  const get = p => hevy(tok, `${path}?page=${p}&pageSize=${size}`), first = await get(1), n = Math.min(max, first.page_count || 1), out = [first[field] || []];
  let next = 2; const work = async () => { while (next <= n) { const p = next++; out[p - 1] = (await get(p))[field] || []; } };
  await Promise.all(Array.from({ length: 6 }, work)); return out.flat();
}

// ---------- Réponses ----------
function json(res, status, body) { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(body)); }
function go(res, url) { res.statusCode = 302; res.setHeader('Cache-Control', 'no-store'); res.setHeader('Location', url); res.end(); }
const route = (method, fn) => async (req, res) => {
  try {
    if (req.method !== method) throw new Fail(405, 'methode');
    if (!ready()) throw new Fail(501, 'off');
    // Une écriture n'est acceptée que depuis notre propre page.
    if (method === 'POST' && req.headers.origin !== new URL(origin(req)).origin) throw new Fail(403, 'origine');
    await fn(req, res);
  } catch (e) {
    if (!(e instanceof Fail)) console.error(e.name); // jamais de jeton ni de donnée dans les journaux
    json(res, e.status || 502, { error: e.code && e instanceof Fail ? e.code : 'hevy' });
  }
};
async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body; // déjà lu par Vercel
  let s = ''; for await (const c of req) { s += c; if (s.length > 20000) throw new Fail(413, 'format'); }
  try { return JSON.parse(s); } catch { throw new Fail(400, 'format'); }
}
module.exports = { OAUTH, Fail, ready, origin, cookies, setCookie, saveSession, clearSession, token, access, hevy, pages, json, go, route, body };
