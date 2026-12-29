// node test-api.js : connexion, lecture et envoi contre un faux Hevy local. `node test-api.js serve` garde les deux serveurs ouverts.
const assert = require('node:assert'), http = require('node:http');
global.Engine = require('./js/engine.js'); const demoSets = require('./js/demo.js');
const MOCK = +process.env.MOCK_PORT || 8201, APP = +process.env.PORT || 8200;
Object.assign(process.env, { PORT: String(APP), APP_URL: `http://127.0.0.1:${APP}`, HEVY_CLIENT_ID: 'id', HEVY_CLIENT_SECRET: 'tres-secret', SESSION_SECRET: 'x'.repeat(40), HEVY_OAUTH_BASE: `http://127.0.0.1:${MOCK}`, HEVY_API_BASE: `http://127.0.0.1:${MOCK}` });

// Compte en allemand : aucun nom n'est reconnu par les règles françaises ou anglaises. Un superset dans Push.
const DE = { 'Développé Couché (Barre)': ['Bankdrücken (Langhantel)', 'chest', 2], 'Écarté (Machine)': ['Butterfly (Maschine)', 'chest', 0], 'Développé Épaules Assis (Machine)': ['Schulterdrücken (Maschine)', 'shoulders', 2], 'Élévation Latérale (Poulie)': ['Seitheben (Kabel)', 'shoulders', 0], 'Extension Triceps Poulie Haute': ['Trizepsdrücken (Kabel)', 'triceps', 0], 'Rowing Assis (Machine)': ['Rudern (Maschine)', 'upper_back', 2], 'Tirage Poitrine (Poulie)': ['Latzug (Kabel)', 'lats', 2], 'Curl Pupitre (Machine)': ['Bizepscurls (Maschine)', 'biceps', 1], 'Curl Marteau (Haltère)': ['Hammercurls (Kurzhantel)', 'biceps', 1], 'Presse à Cuisses': ['Beinpresse', 'quadriceps', 2], 'Extension Jambes (Machine)': ['Beinstrecker (Maschine)', 'quadriceps', 0], 'Leg Curl Allongé (Machine)': ['Beinbeuger (Maschine)', 'hamstrings', 0], 'Extension Mollets Debout (Machine)': ['Wadenheben (Maschine)', 'calves', 0] };
const names = Object.keys(DE), tpl = ex => 'T' + names.indexOf(ex), S = { used: new Set(), access: 'a1', refresh: 'r1', n: 1, routines: 1, posted: [], mode: '', hits: 0 };
const workouts = Object.values(Object.groupBy(demoSets(), s => s.t)).map(L => ({ id: 'w' + L[0].t, title: L[0].title, routine_id: 'r-' + L[0].title, description: 'note privée', start_time: new Date(L[0].t).toISOString(), exercises: Object.values(Object.groupBy(L, s => s.ex)).map(E => ({ title: DE[E[0].ex][0], notes: 'note privée', exercise_template_id: tpl(E[0].ex), superset_id: L[0].title === 'Push' && /Lat|Triceps/.test(E[0].ex) ? 0 : null, sets: E.map(s => ({ type: s.type, weight_kg: s.kg, reps: s.reps })) })) })).reverse();
const routine = id => { const w = workouts.find(w => w.routine_id === id); return w && { id, title: w.title, folder_id: 7, exercises: [...w.exercises.map(e => ({ ...e, rest_seconds: 90, pinned_notes: [{ id: 'n', content: 'coudes serrés' }], sets: e.sets.map(s => ({ ...s, rep_range: { start: 8, end: 12 } })) })), { exercise_template_id: 'INCONNU', superset_id: null, sets: [{ type: 'normal', reps: 5 }] }] }; };
const mock = http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x'), send = (c, o) => { r.statusCode = c; r.setHeader('Content-Type', 'application/json'); r.end(o ? JSON.stringify(o) : ''); }; let b = ''; for await (const c of q) b += c; S.hits++;
  if (u.pathname === '/oauth/authorize') { const to = new URL(u.searchParams.get('redirect_uri')); to.searchParams.set('state', u.searchParams.get('state')); to.searchParams.set(S.mode === 'decline' ? 'error' : 'code', S.mode === 'decline' ? 'access_denied' : 'c' + ++S.n); r.statusCode = 302; r.setHeader('Location', to.href); return r.end(); }
  if (u.pathname === '/api/token') {
    const p = new URLSearchParams(b); if (p.get('client_secret') !== 'tres-secret') return send(401);
    if (p.get('grant_type') === 'refresh_token') { if (p.get('refresh_token') !== S.refresh) return send(400); } else { if (S.used.has(p.get('code'))) return send(400); S.used.add(p.get('code')); }
    S.n++; S.access = 'a'.repeat(1500) + S.n; S.refresh = 'r'.repeat(1500) + S.n; return send(200, { access_token: S.access, refresh_token: S.refresh, expires_in: S.mode === 'court' ? 60 : 3600, username: 'hans' });
  }
  if (q.headers.authorization !== 'Bearer ' + S.access) return send(401);
  if (S.mode === '429') return send(429);
  const page = +u.searchParams.get('page') || 1, size = +u.searchParams.get('pageSize') || 10, cut = (k, L) => size > (k === 'workouts' ? 10 : 100) ? send(400) : send(200, { page, page_count: Math.ceil(L.length / size), [k]: L.slice((page - 1) * size, page * size) });
  if (u.pathname === '/v1/workouts') return cut('workouts', S.mode === 'vide' ? [] : workouts);
  if (u.pathname === '/v1/exercise_templates') return cut('exercise_templates', names.map(n => ({ id: tpl(n), title: DE[n][0], primary_muscle_group: DE[n][1], secondary_muscle_groups: Array(DE[n][2]).fill('x') })));
  if (u.pathname === '/v1/user/info') return send(200, { data: { username: 'hans', weight_unit: 'lbs' } });
  if (u.pathname === '/v1/routines' && q.method === 'POST') { if (S.routines >= 4) return send(403); S.routines++; S.posted.push(JSON.parse(b).routine); return send(201, {}); }
  const m = u.pathname.match(/^\/v1\/routines\/(.+)$/), x = m && q.method === 'GET' && routine(m[1]); return x ? send(200, { routine: x }) : send(404);
}).listen(MOCK, '127.0.0.1');
const app = require('./dev.js');

async function run() {
  const base = process.env.APP_URL, jar = {}, call = async (path, o = {}) => { const r = await fetch(path.startsWith('http') ? path : base + path, { redirect: 'manual', ...o, headers: { cookie: Object.entries(jar).map(([k, v]) => k + '=' + v).join('; '), ...o.headers } }); if (path.startsWith('/') || path.startsWith(base)) for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split(/=(.*)/s); if (/Max-Age=0/.test(c)) delete jar[k]; else jar[k] = v; if (k !== 'ff_on') assert(/HttpOnly/.test(c)); } return r; };
  const login = async () => { let r = await call('/api/login'); r = await call(r.headers.get('location')); return call(r.headers.get('location')); }, post = (path, body, origin = base) => call(path, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) });

  assert.equal((await call('/api/sync')).status, 401);
  S.mode = 'decline'; assert.equal((await login()).headers.get('location'), '/?hevy=refus'); S.mode = '';
  await call('/api/login'); assert.equal((await call('/api/callback?code=vol&state=faux')).headers.get('location'), '/?hevy=erreur', 'un state inconnu est refusé');
  assert.equal((await login()).headers.get('location'), '/');
  assert(!JSON.stringify(jar).includes('aaaa'), 'jetons chiffrés'); assert(jar.ff_s1, 'gros jetons découpés');

  const r = await call('/api/sync'), txt = await r.text(), d = JSON.parse(txt); assert.equal(r.status, 200);
  assert(!/note privée|coudes|tres-secret|aaaa/.test(txt), 'ni note ni jeton dans la réponse'); assert.equal(d.user, 'hans'); assert.equal(d.lb, true); assert.equal(d.rows.length, demoSets().length);
  // Même résultat que la démo d'origine, alors que les noms sont inconnus : les muscles viennent de Hevy.
  const ref = Engine.analyse(demoSets()).order.est, sets = d.rows.map(x => ({ t: x[0], title: d.names[x[1]], ex: d.names[x[2]], type: d.names[x[3]], kg: x[4], reps: x[5], ss: x[6], rid: d.names[x[7]], tpl: d.names[x[8]] }));
  Engine.learn(d.muscles); const A = Engine.analyse(sets); assert(Math.abs(A.order.est - ref) < 1e-9);
  // Superset : toujours côte à côte, dans l'ordre conseillé comme après un déplacement à la main.
  const push = Engine.routines(A).find(x => x.title === 'Push').last, plan = Engine.plan(A, push), near = L => { const i = L.map((e, i) => e.ss != null ? i : -1).filter(i => i >= 0); return i.length === 2 && i[1] - i[0] === 1; };
  for (const g of [null, 'pecs', 'triceps', 'épaules']) assert(near(Engine.optimise(plan, g)), 'superset ' + g);
  let L = Engine.optimise(plan, null); for (const e of L) for (let to = 0; to < L.length; to++) { const M = Engine.move(L, e.id, to); assert(near(M)); assert.equal(new Set(M).size, L.length); if (to !== L.indexOf(e) && e.ss == null) assert.notDeepEqual(M, L, 'un déplacement bouge toujours quelque chose'); }

  const order = Engine.optimise(plan, 'triceps').map(e => e.tpl); assert.equal((await post('/api/routine', { id: push.rid, order }, 'http://mechant.test')).status, 403);
  assert.equal((await post('/api/routine', { id: '../x', order })).status, 400); assert.equal((await post('/api/routine', { id: 'absente', order })).status, 404);
  const s = await post('/api/routine', { id: push.rid, order }); assert.equal(s.status, 200); const got = S.posted[0], src = routine(push.rid);
  assert.equal(got.title, 'Push (Fresh First)'); assert.equal(got.folder_id, 7); assert.equal(got.exercises.length, src.exercises.length, 'aucun exercice perdu');
  assert.deepEqual(got.exercises.map(e => e.exercise_template_id).filter(x => x !== 'INCONNU'), order); assert.equal(got.exercises[0].pinned_notes[0].content, 'coudes serrés'); assert.deepEqual(got.exercises[0].sets[0].rep_range, { start: 8, end: 12 });
  // Exercice ajouté dans l'app, absent de la routine : il arrive à sa place (jamais au milieu d'un superset), avec ses séries. Sans ses séries, ou mal formé, il est ignoré.
  { const add = { AJOUT1: { sets: 3, kg: 40, reps: 8 }, PLANCHE: { sets: 2, kg: 0, reps: 0 }, [order[1]]: { sets: 9, kg: 1, reps: 1 }, 'a/b': { sets: 1, kg: 1, reps: 1 } }, more = [...order.slice(0, 2), 'AJOUT1', ...order.slice(2), 'PLANCHE'];
    const n = S.posted.length; assert.equal((await post('/api/routine', { id: push.rid, order: [...more, 'a/b', 'SANS', 'AJOUT1'], add })).status, 200);
    const ex = S.posted[n].exercises, of = id => ex.find(e => e.exercise_template_id === id); assert.deepEqual(ex.map(e => e.exercise_template_id).filter(x => x !== 'INCONNU'), more);
    assert.equal(ex.length, src.exercises.length + 2); assert.equal(of('AJOUT1').sets.length, 3); assert.equal(of('AJOUT1').sets[0].weight_kg, 40); assert.equal(of('AJOUT1').sets[0].reps, 8);
    assert.equal(of('PLANCHE').sets[0].reps, null); assert.deepEqual(of(order[1]).sets, got.exercises.find(e => e.exercise_template_id === order[1]).sets, 'les séries de la routine ne changent pas'); }
  S.routines = 4; assert.equal((await (await post('/api/routine', { id: push.rid, order })).json()).error, 'refus');

  S.mode = 'court'; await login(); const old = S.refresh; assert.equal((await call('/api/sync')).status, 200); assert.notEqual(S.refresh, old, 'jeton renouvelé'); assert.equal((await call('/api/sync')).status, 200, 'le nouveau jeton a bien été gardé');
  S.mode = '429'; await login(); assert.equal((await (await call('/api/sync')).json()).error, 'limite'); S.mode = '';
  assert.equal((await post('/api/logout', {})).status, 200); assert(!jar.ff_s0 && !jar.ff_on); assert.equal((await call('/api/sync')).status, 401);
  for (const p of ['/.env', '/../.env', '/api/_hevy']) assert.equal((await call(p)).status, 404);
  console.log('API OK'); process.exit(0);
}
if (process.argv[2] === 'serve') console.log('serveurs prêts'); else run().catch(e => { console.error(e); process.exit(1); });
