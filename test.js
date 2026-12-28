// node test.js [export_hevy.csv]
const assert = require('assert'), fs = require('fs');
global.Engine = require('./js/engine.js'); const demoSets = require('./js/demo.js');
assert.equal(new Date(Engine.parseDate('3 août 2026, 21:52')).getMonth(), 7);
assert.equal(Engine.parseDate('27 déc. 2026, 18:32'), Engine.parseDate('27 Dec 2026, 18:32'));
assert.notEqual(Engine.parseDate('1 juin 2026, 10:00'), Engine.parseDate('1 juil. 2026, 10:00'));
assert.equal(Engine.muscle('Leg Curl Assis (Machine)'), 'jambes'); assert.equal(Engine.muscle('Bench Press (Barbell)'), 'pecs'); assert.equal(Engine.muscle('Curl Marteau (Haltère)'), 'biceps');
for (const [n, g] of [['Développé Couché Incliné (Barre)', 'pecs'], ['Développé Militaire Assis (Haltère)', 'épaules'], ['Curl derrière le Dos (Poulie)', 'biceps'], ['Extension Dos (Machine)', 'autre'], ['Vélo Elliptique', 'autre'], ['Relevé de Jambes Allongé', 'autre'], ['Adduction Hanche (Machine)', 'jambes'], ['Tirage vers le Visage', 'dos'], ['Kickback Triceps (Poulie)', 'triceps'], ['Seated Cable Row', 'dos'], ['Triceps Pushdown', 'triceps'], ['Leg Extension (Machine)', 'jambes'], ['Overhead Press (Barbell)', 'épaules']]) assert.equal(Engine.muscle(n), g, n);
assert.throws(() => Engine.fromCSV('a,b\n1,2'));
// La démo anglaise doit donner exactement le même résultat que la française.
{ const f = Engine.analyse(demoSets()), e = Engine.analyse(demoSets(4, 0.006, undefined, 'en')); assert.equal(f.order.est, e.order.est); assert.deepEqual(Engine.routines(f).map(r => Engine.optimise(Engine.plan(f, r.last), null).map(x => x.id)), Engine.routines(e).map(r => Engine.optimise(Engine.plan(e, r.last), null).map(x => x.id))); }
// L'effet injecté est-il retrouvé ? Et en invente-t-on un quand il n'existe pas ?
const S = 60, run = c => { let hit = 0, sig = 0, m = 0; for (let s = 1; s <= S; s++) { const o = Engine.analyse(demoSets(s, c)).order; m += o.est / S; if (o.lo <= -c * 100 && o.hi >= -c * 100) hit++; if (o.sure) sig++; } return { moyenne: +m.toFixed(2), couverture: hit / S, detecte: sig / S }; };
const yes = run(0.006), no = run(0); console.log('effet -0,6 injecté', yes, '\naucun effet', no);
assert(yes.moyenne < -0.4 && yes.moyenne > -0.75 && yes.detecte > 0.7); assert(no.detecte < 0.15);
// L'optimiseur est exact : comparaison avec tous les ordres possibles.
const A = Engine.analyse(demoSets()), R = Engine.routines(A)[0], P = Engine.plan(A, R.last), best = Engine.optimise(P, 'dos', false);
const score = L => { const l = Engine.losses(L); let mv = 0; L.forEach((a, i) => L.slice(i + 1).forEach(b => { if (b.id < a.id) mv++; })); return L.reduce((s, e, i) => s - (e.g === 'dos' ? 50 : 1) * l[i].pct, 0) + 0.15 * mv; };
const perms = a => a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p]));
assert(Math.abs(score(best) - Math.min(...perms(P).map(score))) < 1e-9);
assert.equal(new Set(Engine.optimise(P, null).map(e => e.id)).size, P.length);
// Exercices rares ou abandonnés : comptés dans la fatigue du jour, jamais affichés.
{ const D = demoSets(), days = [...new Set(D.map(s => s.t))], of = n => days.filter(t => D.find(s => s.t === t).title === n), add = (t, title, ex) => ({ t, title, ex, type: 'normal', kg: 40, reps: 8, ss: null }), push = of('Push'), M = 'Développé Militaire (Barre)', O = 'Tirage Vertical (Machine)';
  const X = [...of('Pull').slice(0, 15).map(t => add(t, 'Pull', O)), ...push.slice(0, 5).flatMap(t => [1, 2, 3].map(i => add(t - i * 36e5, 'Vieille routine', i > 1 ? M : 'Écarté (Machine)')))];
  const one = [add(push.at(-1), 'Push', M)], B = Engine.analyse([...X, ...one, ...D]), names = r => Engine.plan(B, r.last).map(e => e.name), Rb = Engine.routines(B), p = Rb.find(r => r.title === 'Push');
  assert(p.last.ex.some(e => e.name === M)); assert(!names(p).includes(M)); assert.equal(names(p).length, 5); assert(!Engine.shown(B, Rb).has(M));
  assert(B.ex[O] === undefined || !B.usual.has(O)); assert(!B.usual.has(O)); assert.equal(B.times[O], 15);
  const dc = Engine.plan(B, p.last).find(e => e.name.startsWith('Développé Couché')); assert(dc.real < 0, 'la fatigue du jour compte');
  // Trois fois récemment : il revient. Longue pause : la période s'élargit au lieu de tout masquer.
  assert(Engine.analyse([...push.slice(-3).map(t => add(t, 'Push', M)), ...D]).usual.has(M));
  const gap = Engine.analyse([...D, ...D.filter(s => s.t === push.at(-1)).map(s => ({ ...s, t: s.t + 120 * 864e5 }))]); assert.equal(Engine.plan(gap, gap.ses.at(-1)).length, 5);
  // Séance rare : elle reste affichée avec ses exercices habituels, sauf celui fait une seule fois. La preuve les montre aussi.
  for (const ago of [[230, 170, 110, 70], [200, 120, 50, 9]]) {
    const low = ago.flatMap((d, i) => ['Squat (Barre)', 'Soulevé de Terre Roumain (Barre)', ...(i === 3 ? ['Fentes (Haltère)'] : [])].map(x => add(days.at(-1) - d * 864e5 - 36e5, 'Lower', x)));
    const Z = Engine.analyse([...low, ...D]), Rz = Engine.routines(Z), r = Rz.find(r => r.title === 'Lower');
    assert(r, 'la séance rare reste'); assert.equal(Rz.length, 5); assert(Engine.shown(Z, Rz).has('Squat (Barre)'));
    assert.deepEqual(Engine.plan(Z, r.last).map(e => e.name), ['Squat (Barre)', 'Soulevé de Terre Roumain (Barre)']);
  }
  // Exercice habituel sauté à la dernière séance : il reste dans la liste, à sa place. Abandonné depuis 3 séances : il en sort, mais on peut l'ajouter.
  { const I = 'Développé Couché Incliné (Smith Machine)', first = 'Développé Couché (Barre)';
    const mix = turns => D.flatMap(s => s.title === 'Push' && s.ex === first && s.type !== 'warmup' && turns.includes(push.length - 1 - push.indexOf(s.t)) ? [s, { ...s, ex: I, kg: 40 }] : [s]);
    const list = (turns, picked) => { const Z = Engine.analyse(mix(turns)), S = Engine.routines(Z).find(r => r.title === 'Push').last; assert(!S.ex.some(e => e.name === I)); return { L: Engine.plan(Z, S, picked), X: Engine.extras(Z, S, picked) }; };
    for (const turns of [[1, 2, 3, 4, 5, 6], [1, 3, 5], [2, 4, 6, 7]]) { const { L, X } = list(turns), i = L.findIndex(e => e.name === I); assert.equal(i, L.findIndex(e => e.name === first) + 1, turns + ''); assert.equal(L.length, 6); assert(L[i].sets === 3 && L[i].kg === 40 && L[i].real < 0); assert(!X.includes(I)); assert.deepEqual(L.map(e => e.id), [0, 1, 2, 3, 4, 5]); }
    const gone = list([3, 4, 5, 6, 7]); assert.equal(gone.L.length, 5); assert.deepEqual(gone.X, [I]);
    const back = list([3, 4, 5, 6, 7], new Set([I])); assert.equal(back.L.length, 6); assert.deepEqual(back.X, []); }
  // Gainage et cardio n'ont pas de reps : faits à chaque séance, ils restent affichés.
  assert(Engine.analyse([...push.map(t => ({ ...add(t, 'Push', 'Planche'), kg: 0, reps: 0 })), ...D]).usual.has('Planche'));
  assert.equal(Engine.routines(Engine.analyse(D)).length, 4);
}
if (process.argv[2]) {
  const t0 = Date.now(), A = Engine.analyse(Engine.fromCSV(fs.readFileSync(process.argv[2], 'utf8'))), f = e => e && `${e.est.toFixed(2)} [${e.lo.toFixed(2)} ; ${e.hi.toFixed(2)}] n=${e.n}`;
  console.log(A.ses.length, 'séances,', Date.now() - t0, 'ms\nordre', f(A.order), '\nrepos', f(A.rest), '\ntard', f(A.late)); console.log(JSON.stringify(A.splits));
  for (const e of Object.values(A.ex)) console.log(e.ex.padEnd(50), f(e), e.sure ? 'net' : '');
  for (const r of Engine.routines(A)) { const p = Engine.plan(A, r.last), show = L => { const l = Engine.losses(L); return L.map((e, i) => `${e.name} ${l[i].pct.toFixed(1)}`).join(' | '); };
    console.log('\n' + r.title, r.n, '\n avant ', show(p)); for (const g of [null, ...new Set(p.map(e => e.g).filter(g => g !== 'autre'))]) console.log(' ' + (g || 'équilibre'), show(Engine.optimise(p, g))); }
}
console.log('OK');
