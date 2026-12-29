/* Fresh First — moteur d'analyse. Fonctions pures, sans dépendance : même code pour le CSV, la démo et (plus tard) l'API Hevy. */
const Engine = (() => {
  const DAY = 864e5;

  // ---------- 1. Lecture du CSV Hevy ----------
  function parseCSV(text) {
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const MONTHS = { jan: 0, janv: 0, fev: 1, fevr: 1, feb: 1, mar: 2, mars: 2, avr: 3, apr: 3, mai: 4, may: 4, juin: 5, jun: 5, juil: 6, jul: 6, aou: 7, aout: 7, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
  function parseDate(s) {
    const m = plain(s).match(/^(\d{1,2}) ([a-z]+)\.? (\d{4}),? (\d{1,2}):(\d{2})/);
    if (m && m[2] in MONTHS) return new Date(+m[3], MONTHS[m[2]], +m[1], +m[4], +m[5]).getTime();
    const t = Date.parse(s); return isNaN(t) ? null : t;
  }
  // Ne garde que l'utile : les notes personnelles ne sont jamais conservées.
  function fromCSV(text) {
    const [head, ...body] = parseCSV(text.replace(/^\ufeff/, ''));
    const at = n => (head || []).indexOf(n);
    const need = ['title', 'start_time', 'exercise_title', 'set_type', 'reps'];
    const lb = at('weight_kg') < 0 && at('weight_lbs') >= 0;
    const w = lb ? at('weight_lbs') : at('weight_kg');
    if (need.some(n => at(n) < 0) || w < 0) throw new Error('format');
    const sets = [];
    for (const r of body) {
      if (r.length < head.length) continue;
      const t = parseDate(r[at('start_time')]); if (t == null) continue;
      sets.push({ t, title: r[at('title')], ex: r[at('exercise_title')], type: r[at('set_type')], kg: (parseFloat(r[w]) || 0) * (lb ? 0.45359237 : 1), reps: parseFloat(r[at('reps')]) || 0, ss: r[at('superset_id')] || null });
    }
    if (!sets.length) throw new Error('vide');
    sets.lb = lb; // unité d'affichage ; les calculs restent en kg
    return sets;
  }

  // ---------- 2. Muscles ----------
  const RULES = [
    ['jambes', /leg curl|leg press|leg extension|extension jambes|presse a cuisses|hanche|hip (ad|ab)duction|squat|fentes|lunge|releve de bassin|hip thrust|roumain|romanian/],
    ['autre', /poignet|wrist|forarm|forearm|crunch|abdos|planche|plank|rotation|jambes|mollet|calf|extension dos|back extension|tapis|\bvelo\b|spinning|echauffement|shrug/],
    ['triceps', /triceps|skullcrusher|pushdown/],
    ['pecs', /developpe couche|bench press|ecarte|chest|fly|dips?\b/],
    ['épaules', /elevation|lateral raise|front raise|militaire|epaules|shoulder|overhead press/],
    ['dos', /tirage|rowing|\brow\b|traction|pull ?up|chin ?up|pulldown|oiseau|rear delt|face pull|muscle up/],
    ['biceps', /curl/],
  ];
  let cache = {}, compound = {};
  const HEVY = { chest: 'pecs', triceps: 'triceps', biceps: 'biceps', shoulders: 'épaules', lats: 'dos', upper_back: 'dos', quadriceps: 'jambes', hamstrings: 'jambes', glutes: 'jambes', abductors: 'jambes', adductors: 'jambes' };
  // Muscles donnés par Hevy : { nom: [muscle principal, nombre de muscles secondaires] }. Sans eux, on devine d'après le nom.
  function learn(map = {}) {
    cache = {}; compound = {};
    for (const [ex, [m, others]] of Object.entries(map)) {
      const guess = muscle(ex), g = HEVY[m] || 'autre';
      cache[ex] = g === 'épaules' && guess === 'dos' ? 'dos' : g; // l'arrière d'épaule travaille avec le dos
      if (guess === 'autre' && g !== 'autre' && others > 1) compound[ex] = true; // nom inconnu : plusieurs muscles = gros mouvement
    }
  }
  const muscle = ex => cache[ex] ??= (RULES.find(([, re]) => re.test(plain(ex))) || ['autre'])[0];
  const PUSH = ['pecs', 'triceps', 'épaules'], PULL = ['dos', 'biceps'];
  const linked = (a, b) => a !== 'autre' && (a === b || (PUSH.includes(a) && PUSH.includes(b)) || (PULL.includes(a) && PULL.includes(b)));

  // ---------- 3. Une observation par exercice et par séance ----------
  const e1rm = s => s.kg * (1 + Math.min(s.reps, 20) / 30); // Epley
  function sessions(sets) {
    const m = new Map();
    for (const s of sets) { if (!m.has(s.t)) m.set(s.t, { t: s.t, title: s.title, rid: s.rid || null, ex: [] }); const S = m.get(s.t); let e = S.ex.find(e => e.name === s.ex); if (!e) S.ex.push(e = { name: s.ex, ss: s.ss ?? null, tpl: s.tpl, sets: [] }); e.sets.push(s); }
    return [...m.values()].sort((a, b) => a.t - b.t);
  }
  const working = e => e.sets.filter(s => s.type !== 'warmup' && s.reps > 0);
  function observe(ses) {
    const obs = [], last = {}, variants = {};
    for (const S of ses) {
      const d = new Date(S.t), day = Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / DAY), done = {};
      for (const e of S.ex) {
        const g = muscle(e.name), W = working(e), loaded = W.filter(s => s.kg > 0);
        if (g !== 'autre' && loaded.length) {
          const top = loaded.reduce((a, b) => e1rm(b) > e1rm(a) ? b : a), v = e1rm(top);
          // Même nom, autre exercice (un bras, autre machine) : on ouvre une série séparée si la charge saute de plus de 35 %.
          const L = variants[e.name] ??= [];
          let k = L.filter(c => Math.max(v / c.lvl, c.lvl / v) < 1.35).sort((a, b) => Math.abs(Math.log(v / a.lvl)) - Math.abs(Math.log(v / b.lvl)))[0];
          if (!k) L.push(k = { id: e.name + '#' + L.length, n: 0, kgs: [] });
          k.lvl = v; k.n++; k.kgs.push(top.kg); k.last = S.t;
          const prior = Object.entries(done).reduce((n, [m, c]) => n + (linked(g, m) ? c : 0), 0);
          obs.push({ t: S.t, day, ex: e.name, key: k.id, g, y: Math.log(v), kg: top.kg, reps: top.reps, prior, rest: last[g] == null ? null : day - last[g], hour: d.getHours() + d.getMinutes() / 60 });
        }
        done[g] = (done[g] || 0) + W.length;
      }
      for (const m in done) last[m] = day;
    }
    return { obs, variants };
  }

  // ---------- 4. Écart à la tendance du moment (régression locale, séance testée exclue) ----------
  // `get` choisit la grandeur : la perf, mais aussi le nombre de séries déjà faites. Retirer la même tendance
  // des deux côtés évite de surestimer la perte quand ta routine change au fil des mois.
  function residuals(list, get, bw = 25) {
    const T = list.map(o => o.t / DAY), Y = list.map(get), k = -0.5 / (bw * bw), far = 5 * bw;
    return list.map((_, i) => {
      let a = 0, b = 0, c = 1e-3, p = 0, q = 0;
      for (let j = 0; j < T.length; j++) {
        const x = T[j] - T[i]; if (j === i || x > far || x < -far) continue;
        const w = Math.exp(k * x * x), wx = w * x; a += w; b += wx; c += wx * x; p += w * Y[j]; q += wx * Y[j];
      }
      const det = a * c - b * b;
      return det > 1e-9 ? Y[i] - (p * c - q * b) / det : NaN;
    });
  }
  // Même tendance, évaluée à n'importe quelle date : sert à tracer la courbe de progression.
  function trend(list, t, bw = 25) {
    let a = 0, b = 0, c = 1e-3, p = 0, q = 0;
    for (const o of list) { const x = (o.t - t) / DAY, w = Math.exp(-0.5 * (x / bw) ** 2); a += w; b += w * x; c += w * x * x; p += w * o.y; q += w * x * o.y; }
    const det = a * c - b * b; return a > 0.05 && det > 1e-9 ? Math.exp((p * c - q * b) / det) : null;
  }
  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  const WIDEN = 1.12;
  // Pente commune, chaque exercice étant comparé à lui-même ; incertitude par tirage de séances entières.
  function effect(pts, f, B = 1500) {
    const groups = {}, z = [], by = {};
    for (const o of pts) { const x = f(o); if (x != null) (groups[o.key] ??= []).push({ o, t: o.t, x }); }
    for (const k in groups) { const L = groups[k], X = residuals(L, p => p.x); L.forEach((p, i) => { if (Number.isFinite(X[i])) { p.x = X[i]; z.push(p); } }); }
    for (const p of z) { const g = by[p.o.key] ??= { x: 0, y: 0, n: 0 }; g.x += p.x; g.y += p.o.r; g.n++; }
    const S = {};
    for (const p of z) { const g = by[p.o.key], a = p.x - g.x / g.n, b = p.o.r - g.y / g.n, s = S[p.o.t] ??= [0, 0]; s[0] += a * b; s[1] += a * a; }
    const L = Object.values(S), num = L.reduce((n, s) => n + s[0], 0), den = L.reduce((n, s) => n + s[1], 0);
    if (den < 1e-9 || L.length < 8) return null;
    const r = rng(7), bs = [];
    for (let b = 0; b < B; b++) { let n = 0, d = 0; for (let i = 0; i < L.length; i++) { const s = L[r() * L.length | 0]; n += s[0]; d += s[1]; } if (d > 1e-9) bs.push(n / d); }
    bs.sort((a, b) => a - b);
    // Le tirage seul donne une fourchette un peu étroite (92 % au lieu de 95 % sur des sportifs simulés) : on l'élargit de WIDEN.
    const est = num / den, lo = est - (est - bs[bs.length * .025 | 0]) * WIDEN, hi = est + (bs[bs.length * .975 | 0] - est) * WIDEN;
    return { est, lo, hi, n: z.length, sure: lo > 0 || hi < 0 };
  }

  // Exercices que tu fais vraiment en ce moment : au moins 3 fois en 2 mois, ou sur tes 20 dernières séances si tu t'entraînes peu.
  // Les autres (essai, dépannage, exercice abandonné) servent encore au calcul, mais ne sont plus affichés.
  function habits(ses) {
    const end = ses[ses.length - 1].t, since = Math.min(end - 60 * DAY, ses[Math.max(0, ses.length - 20)].t), times = {}, recent = {};
    for (const S of ses) for (const e of S.ex) { times[e.name] = (times[e.name] || 0) + 1; if (S.t >= since) recent[e.name] = (recent[e.name] || 0) + 1; }
    return { since, times, usual: new Set(Object.keys(recent).filter(n => recent[n] >= 3)) };
  }

  function analyse(sets) {
    const ses = sessions(sets), { obs, variants } = observe(ses), by = {}, pts = [];
    for (const o of obs) (by[o.key] ??= []).push(o);
    for (const k in by) { if (by[k].length < 10) continue; const L = by[k], r = residuals(L, o => 100 * o.y), x = residuals(L, o => o.prior); L.forEach((o, i) => { o.r = r[i]; o.px = x[i]; if (Math.abs(o.r) < 25 && Number.isFinite(o.px)) pts.push(o); }); }
    const order = effect(pts, o => o.prior);
    const rest = effect(pts, o => o.rest == null || o.rest > 10 ? null : +(o.rest >= 4));
    const late = effect(pts, o => +(o.hour >= 20));

    // Coût propre à chaque exercice, ramené vers ta moyenne quand il y a peu de données.
    const ex = {};
    const fit = Object.keys(by).map(k => {
      const L = pts.filter(o => o.key === k), n = L.length; if (n < 10) return null;
      const mean = get => L.reduce((s, o) => s + get(o), 0) / n, mx = mean(o => o.px), my = mean(o => o.r);
      const den = L.reduce((s, o) => s + (o.px - mx) ** 2, 0); if (den < 8) return null;
      const b = L.reduce((s, o) => s + (o.px - mx) * (o.r - my), 0) / den;
      const se = Math.sqrt(L.reduce((s, o) => s + (o.r - my - b * (o.px - mx)) ** 2, 0) / (n - 2) / den);
      return { k, ex: L[0].ex, g: L[0].g, n, b, v: se * se };
    }).filter(Boolean);
    const b0 = order ? order.est : 0;
    const w = fit.map(f => 1 / f.v), W = w.reduce((a, b) => a + b, 0), Q = fit.reduce((s, f, i) => s + w[i] * (f.b - b0) ** 2, 0);
    const C = W - w.reduce((s, x) => s + x * x, 0) / (W || 1), tau = Math.max(0.02, C > 0 ? (Q - fit.length) / C : 0);
    for (const f of fit) {
      const own = tau / (tau + f.v), est = own * f.b + (1 - own) * b0, sd = Math.sqrt(own * f.v + (1 - own) ** 2 * (order ? ((order.hi - order.lo) / 3.92) ** 2 : 0));
      const c = { ...f, est, lo: est - 1.96 * sd, hi: est + 1.96 * sd }; c.sure = c.hi < 0;
      if (!ex[f.ex] || variants[f.ex].find(v => v.id === f.k).last > variants[f.ex].find(v => v.id === ex[f.ex].k).last) ex[f.ex] = c;
    }
    const splits = Object.entries(variants).map(([name, L]) => ({ name, parts: L.filter(v => v.n >= 4).map(v => ({ n: v.n, kg: v.kgs.slice().sort((a, b) => a - b)[v.kgs.length >> 1] })) })).filter(s => s.parts.length > 1 && Math.max(...s.parts.map(p => p.kg)) > 1.3 * Math.min(...s.parts.map(p => p.kg)));
    return { ...habits(ses), ses, pts, order, rest, late, ex, splits };
  }

  // ---------- 5. Réorganiser une routine ----------
  // Quels exercices montrer pour une séance ? On part de la dernière, qui n'est pas toujours complète (machine prise, manque de temps).
  //  - on retire ce que tu fais rarement : ni souvent en ce moment, ni une fois sur deux dans cette séance (6 dernières fois) ;
  //  - on remet ce que tu y fais d'habitude mais que tu as sauté : fait dans une des 3 dernières, et assez souvent ;
  //  - `picked` : les exercices que tu ajoutes toi-même. `extras` : ceux que tu peux encore ajouter.
  function roster(A, S, picked) {
    const k = S.title.trim(), H = A.ses.filter(x => x.title.trim() === k && x.t <= S.t).slice(-12), six = H.slice(-6), has = (x, n) => x.ex.some(e => e.name === n);
    const count = n => six.filter(x => has(x, n)).length, half = n => count(n) > 1 && count(n) >= six.length / 2, mine = n => !!picked && picked.has(n), real = L => L.filter(m => muscle(m.e.name) !== 'autre').length > 1;
    const last = S.ex.map(e => ({ e, S })), kept = last.filter(m => A.usual.has(m.e.name) || half(m.e.name) || mine(m.e.name)), out = real(kept) ? kept : last;
    const names = [...new Set(H.slice().reverse().flatMap(x => x.ex.map(e => e.name)))].filter(n => !out.some(m => m.e.name === n)), extras = [];
    for (const n of names) {
      const skipped = !has(S, n) && six.slice(-3).some(x => has(x, n)) && (half(n) || (A.usual.has(n) && count(n) > 1));
      if (!skipped && !mine(n)) { extras.push(n); continue; }
      // Il reprend sa place : juste après l'exercice qui le précédait la dernière fois, sans couper un superset.
      const X = H.filter(x => has(x, n)).pop(), i = X.ex.findIndex(e => e.name === n); let at = 0;
      for (let j = i - 1; j >= 0 && !at; j--) at = out.findIndex(m => m.e.name === X.ex[j].name) + 1;
      while (at > 0 && at < out.length && out[at].S === out[at - 1].S && out[at].e.ss != null && out[at].e.ss === out[at - 1].e.ss) at++;
      out.splice(at, 0, { e: X.ex[i], S: X });
    }
    return { out, extras: extras.sort((a, b) => count(b) - count(a)).slice(0, 8) };
  }
  const extras = (A, S, picked) => roster(A, S, picked).extras;
  // Exercices de la page du détail du calcul : les habituels, et ceux des séances faites depuis moins de 6 mois.
  const shown = (A, R) => new Set([...A.usual, ...R.filter(r => r.last.t >= A.ses[A.ses.length - 1].t - 180 * DAY).flatMap(r => roster(A, r.last).out.map(m => m.e.name))]);
  function routines(A) {
    const m = new Map();
    for (const S of A.ses) { const k = S.title.trim(), r = m.get(k) || { title: k, n: 0 }; r.n++; r.last = S; m.set(k, r); }
    const all = [...m.values()].filter(r => r.last.ex.filter(e => muscle(e.name) !== 'autre').length > 1).sort((a, b) => b.last.t - a.last.t);
    const often = all.filter(r => r.n >= 3); return (often.length ? often : all).slice(0, 8);
  }
  function plan(A, S, picked) {
    const item = e => {
      const W = working(e), top = W.reduce((a, b) => !a || e1rm(b) > e1rm(a) ? b : a, null), c = A.ex[e.name], g = muscle(e.name);
      return { name: e.name, ss: e.ss, tpl: e.tpl, g, sets: W.length, reps: top ? top.reps : 0, kg: top ? top.kg : 0, cost: g === 'autre' ? 0 : Math.min(0, c ? c.est : A.order ? A.order.est : 0), own: !!(c && c.sure), n: c ? c.n : 0, times: A.times[e.name] || 0 };
    };
    // `real` : perte subie le jour où l'exercice a été fait, exercices masqués compris. Elle donne les reps que tu ferais au frais.
    const L = roster(A, S, picked).out.map((m, id) => ({ id, ...item(m.e), ss: m.S === S ? m.e.ss : null, real: losses(m.S.ex.map(item))[m.S.ex.indexOf(m.e)].pct }));
    for (const e of L) if (e.ss != null && L.filter(x => x.ss === e.ss).length < 2) e.ss = null;
    return L;
  }
  // Perte estimée (%) de chaque exercice pour un ordre donné.
  function losses(list) { return list.map((e, i) => { let p = 0; for (let j = 0; j < i; j++) if (linked(e.g, list[j].g)) p += list[j].sets; return { prior: p, pct: e.cost * p }; }); }
  const repsFor = (pct, reps) => Math.abs(pct) / 100 * (30 + Math.min(reps, 20));
  // Teste tous les ordres possibles (jusqu'à 16 exercices). La priorité passe avant tout le reste ; à résultat égal, on bouge le moins possible.
  const heavy = ex => compound[ex] || /developpe|bench press|chest press|shoulder press|overhead press|rowing|\brow\b|traction|pull ?up|chin ?up|pulldown|tirage (poitrine|machine|horizontal|vertical|haut)|presse|leg press|squat|souleve|deadlift|dips?\b|fentes|lunge/.test(plain(ex)) && !/triceps/.test(plain(ex));
  // bigFirst : un exercice d'isolation ne passe pas avant un gros mouvement des mêmes muscles, sauf s'il vise ta priorité.
  const MAX_EXACT = 16;
  // Un superset se déplace d'un bloc.
  function blocks(list) { const out = [], by = {}; for (const e of list) { if (e.ss == null) out.push([e]); else if (by[e.ss]) by[e.ss].push(e); else out.push(by[e.ss] = [e]); } return out; }
  function optimise(list, priority, bigFirst = true) {
    const first = e => priority != null && (e.id === priority || e.g === priority), U = blocks(list), n = U.length;
    if (n > MAX_EXACT) return list.slice();
    const weight = e => -(first(e) ? 50 : 1) * e.cost, big = U.map(u => u.some(e => heavy(e.name)));
    const S = U.map(u => U.map(v => u.reduce((s, e) => s + weight(e) * v.reduce((c, f) => c + (linked(e.g, f.g) ? f.sets : 0), 0), 0)));
    const own = U.map(u => u.reduce((s, e, i) => s + weight(e) * u.slice(0, i).reduce((c, f) => c + (linked(e.g, f.g) ? f.sets : 0), 0), 0));
    // before[i] : gros mouvements liés qui doivent passer avant le bloc i (un bit par bloc).
    const before = U.map((u, i) => !bigFirst || big[i] || u.some(first) ? 0 : U.reduce((m, v, j) => big[j] && u.some(e => v.some(f => heavy(f.name) && linked(f.g, e.g))) ? m | 1 << j : m, 0));
    // Programmation dynamique sur les sous-ensembles : exact.
    const N = 1 << n, F = new Float64Array(N).fill(Infinity), from = new Int8Array(N); F[0] = 0;
    for (let u = 0; u < N - 1; u++) {
      if (F[u] === Infinity) continue;
      let skipped = 0; // blocs d'avant qui attendent encore : on bouge le moins possible
      for (let i = 0; i < n; i++) {
        if (u >> i & 1) continue;
        if ((before[i] & ~u) === 0) {
          let c = F[u] + own[i] + 0.15 * skipped; for (let j = 0; j < n; j++) if (u >> j & 1) c += S[i][j];
          const v = u | 1 << i; if (c < F[v] - 1e-12) { F[v] = c; from[v] = i; }
        }
        skipped++;
      }
    }
    const out = []; for (let u = N - 1; u; u ^= 1 << from[u]) out.unshift(...U[from[u]]);
    return out;
  }
  // Déplacement à la main : un superset suit l'exercice déplacé, et rien ne s'insère au milieu d'un autre superset.
  function move(list, id, to) {
    const i = list.findIndex(e => e.id === id), d = Math.sign(to - i); if (!d) return list;
    const x = list[i], l = list.slice(); l.splice(to, 0, l.splice(i, 1)[0]);
    const mate = e => e === x || (x.ss != null && e.ss === x.ss), run = l.filter(mate), rest = l.filter(e => !mate(e));
    let at = l.slice(0, l.indexOf(x)).filter(e => !mate(e)).length;
    while (at > 0 && at < rest.length && rest[at - 1].ss != null && rest[at - 1].ss === rest[at].ss) at += d;
    rest.splice(at, 0, ...run); return rest;
  }
  return { fromCSV, parseDate, muscle, linked, analyse, routines, shown, extras, plan, losses, optimise, heavy, repsFor, move, learn, trend, rng };
})();
if (typeof module !== 'undefined') module.exports = Engine;
