/* État, vues et événements. */
{
  const $ = id => document.getElementById(id), KEY = 'fresh-first-v2', LANG = 'fresh-first-lang';
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del(k) { try { localStorage.removeItem(k); } catch { /* stockage bloqué */ } } };
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const SPAN = 6; // les pertes par exercice sont affichées pour 6 séries déjà faites

  let lang = store.get(LANG) || (navigator.language.startsWith('fr') ? 'fr' : 'en'), T = I18N[lang];
  let hevy = null; // compte connecté : { user }
  let sets, demo = true, A, R = [], sel = 0, base = [], now = [], focus = null, manual = false, edit = false;
  let picked = {}; // exercices ajoutés à la main, par séance

  // ---------- Mise en forme ----------
  const num = (x, d = 1) => new Intl.NumberFormat(T.locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(x);
  const share = (x, d = 1) => new Intl.NumberFormat(T.locale, { style: 'percent', minimumFractionDigits: d, maximumFractionDigits: d }).format(x / 100);
  const pct = (x, d = 1) => (+Math.abs(x).toFixed(d) === 0 ? '' : x < 0 ? '−' : '+') + share(Math.abs(x), d);
  const day = (t, o = { day: 'numeric', month: 'short' }) => new Date(t).toLocaleDateString(T.locale, o);
  const unit = () => sets.lb ? 'lb' : 'kg', K = () => sets.lb ? 1 / 0.45359237 : 1;
  const load1 = kg => { const v = +(kg * K()).toFixed(1); return `${num(v, v % 1 ? 1 : 0)} ${unit()}`; };
  // « Écarté (Machine) » : le matériel passe en petit pour laisser la place au nom.
  const cut = s => { const m = s.match(/^(.*\S)\s*\(([^()]+)\)$/); return m ? [m[1], m[2]] : [s, '']; };
  const short = s => esc(cut(s)[0]), kit = s => esc(cut(s)[1]);

  // ---------- Données ----------
  function load(data, isDemo, account = null, muscles) {
    picked = {}; sets = data; demo = isDemo; hevy = account; Engine.learn(muscles); document.body.classList.remove('loading'); A = Engine.analyse(sets); R = Engine.routines(A); A.shown = Engine.shown(A, R); for (const r of R) r.gain = gainOf(r); sel = worstRoutine();
    render();
  }
  const loadDemo = () => { const d = new Date(); d.setDate(d.getDate() - 1); load(demoSets(4, 0.006, d, lang), true); };
  // Format compact : chaque nom n'est écrit qu'une fois.
  function save() {
    const names = [], ix = new Map(), id = s => { if (!ix.has(s)) { ix.set(s, names.length); names.push(s); } return ix.get(s); };
    const rows = sets.map(s => [s.t, id(s.title), id(s.ex), id(s.type), +s.kg.toFixed(3), s.reps, s.ss]);
    return store.set(KEY, JSON.stringify({ lb: !!sets.lb, names, rows }));
  }
  function unpack({ names: n, rows, lb }) { const out = rows.map(r => ({ t: r[0], title: n[r[1]], ex: n[r[2]], type: n[r[3]], kg: r[4], reps: r[5], ss: r[6] ?? null, rid: n[r[7]], tpl: n[r[8]] })); out.lb = lb; return out; }
  function restore() {
    try { const d = JSON.parse(store.get(KEY)); return d && d.rows.length ? unpack(d) : null; } catch { return null; }
  }
  async function read(file) {
    if (!file) return; $('msg').textContent = '';
    let data; try { data = Engine.fromCSV(await file.text()); } catch (e) { $('msg').textContent = e.message === 'vide' ? T.errEmpty : T.errFormat; $('importer').showPopover(); return; }
    load(data, false); const kept = save();
    location.hash = 'seance'; scrollTo(0, 0);
    if (kept) $('importer').hidePopover(); else { $('msg').textContent = T.errStore; $('importer').showPopover(); }
  }

  // ---------- Compte Hevy ----------
  // Les séances lues par la connexion restent en mémoire : rien n'est écrit dans le navigateur.
  const api = async (path, body) => { let r, d; try { r = await fetch('/api/' + path, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); d = await r.json(); } catch { throw new Error('hevy'); } if (!r.ok) throw new Error(d.error); return d; };
  const why = e => T.err[e.message] || T.err.hevy;
  function tell(text) { $('msg').textContent = text; $('importer').showPopover(); }
  async function sync() {
    document.body.classList.add('loading'); route(); $('q1').textContent = T.reading; $('q1s').textContent = T.readingSub;
    try { const d = await api('sync'); if (!d.rows.length) throw new Error('vide'); load(unpack(d), false, { user: d.user }, d.muscles); } catch (e) { start(); tell(why(e)); }
  }
  async function send() {
    const r = R[sel].last, b = $('sendOk'); b.disabled = true; $('sendMsg').textContent = T.sending;
    try { const d = await api('routine', { id: r.rid, order: now.map(e => e.tpl), add: Object.fromEntries(now.map(e => [e.tpl, { sets: e.sets, kg: e.kg, reps: e.reps }])) }); $('sendMsg').textContent = T.sent(d.title); b.hidden = true; } catch (e) { $('sendMsg').textContent = e.message === 'refus' ? T.errLimit : e.message === 'absent' ? T.errGone : why(e); }
    b.disabled = false;
  }

  // ---------- Cadre ----------
  // Le bouton montre et annonce le thème qu'il va mettre.
  function theme() { const dark = Theme.now() === 'dark'; $('theme').querySelector('use').setAttribute('href', dark ? '#i-sun' : '#i-moon'); $('theme').setAttribute('aria-label', dark ? T.toLight : T.toDark); $('theme').title = dark ? T.toLight : T.toDark; }
  function render(sameSet) {
    T = I18N[lang]; document.documentElement.lang = lang; document.title = T.docTitle;
    for (const el of document.querySelectorAll('[data-t]')) el.textContent = T[el.dataset.t];
    for (const el of document.querySelectorAll('[data-label]')) el.setAttribute('aria-label', T[el.dataset.label]);
    $('lang').textContent = T.langBtn; $('lang').setAttribute('aria-label', T.langLabel); $('lang').lang = lang === 'fr' ? 'en' : 'fr';
    $('wipe').hidden = demo || !!hevy; $('connect').hidden = !!hevy; $('account').hidden = !hevy; $('who').textContent = hevy ? T.connected(hevy.user) : '';
    $('importBtn').textContent = hevy ? T.account : demo ? T.connectShort : T.importBtn;
    theme(); routines(); pick(sel, sameSet ? focus : null); proof(); route();
  }
  // Trois étapes, une par écran, puis le détail du calcul. Le bouton Retour du navigateur marche aussi.
  const STEPS = ['seance', 'choix', 'ordre'];
  let before = '';
  function route() {
    const [v, arg] = location.hash.slice(1).split('/'), page = document.body.classList.contains('loading') ? 'seance' : v === 'preuve' || (R.length && able() && STEPS.includes(v)) ? v : 'seance', n = STEPS.indexOf(page);
    for (const x of document.querySelectorAll('main > section')) x.hidden = x.id !== 'v-' + page;
    $('nav').hidden = !able() && page === 'seance'; $('stepN').textContent = n < 0 ? '' : T.step(n + 1); $('prog').hidden = n < 0; [...$('prog').children].forEach((x, i) => x.classList.toggle('on', i <= n));
    if (page === 'preuve') { let k; try { k = decodeURIComponent(arg || ''); } catch { k = ''; } detail(k); }
    $('back').hidden = n === 0; $('back').href = n > 0 ? '#' + STEPS[n - 1] : arg && before === '#preuve' ? '#preuve' : '#ordre';
  }

  // ---------- Séance ----------
  const able = () => !!(A && (A.order || Object.keys(A.ex).length)); // assez de séances pour mesurer quelque chose
  // Reps perdues, arrondies : les étiquettes et les phrases disent toujours la même chose.
  const lost = (e, pct) => e.g === 'autre' ? 0 : Math.round(Engine.repsFor(pct, e.reps));
  const planOf = r => { const P = Engine.plan(A, r.last, picked[r.title]), L = Engine.losses(P); return P.map((e, i) => { const l = lost(e, L[i].pct); return { ...e, was: l, total: Math.min(30, Math.round(e.reps) + lost(e, e.real)) }; }); };
  // Exercice qui perd le plus ; à égalité, celui dont l'effet est net.
  // Un exercice fait moins de 10 fois ne passe devant que si aucun autre ne perd de reps.
  const known = e => e.times >= 10, lifts = P => P.filter(e => e.g !== 'autre');
  const worst = P => (lifts(P).some(e => known(e) && e.was) ? lifts(P).filter(known) : lifts(P)).reduce((m, e) => !m || e.was + e.own / 2 > m.was + m.own / 2 ? e : m, null);
  // Reps gagnées sur cet exercice si on le privilégie.
  function gainOf(r) { const P = planOf(r), w = worst(P); if (!w || !w.was) return 0; const N = Engine.optimise(P, w.id), i = N.findIndex(e => e.id === w.id); return Math.max(0, w.was - lost(w, Engine.losses(N)[i].pct)); }
  // On propose la routine où il y a le plus à gagner, parmi celles que tu fais en ce moment.
  function worstRoutine() { let b = 0, v = -1; R.forEach((r, i) => { const w = worst(planOf(r)), x = w ? (w.was + w.own / 2) * (known(w) ? 1 : .01) * (r.last.t >= A.since ? 1 : .001) : 0; if (x > v) { v = x; b = i; } }); return b; }

  const card = (name, value, on, title, sub, val, cls) => `<label class="card"><input type="radio" name="${name}" value="${value}"${on ? ' checked' : ''}><span class="nm"><b>${title}</b><small>${sub}</small></span><span class="val ${cls}">${val}</span></label>`;

  // Étape 1 : quelle séance ?
  function routines() {
    const ok = R.length && able(); $('intro').hidden = !demo; $('routines').hidden = $('go1').hidden = !ok;
    $('q1').textContent = ok ? T.q1 : T.h1None; $('q1s').textContent = ok ? T.q1s : R.length ? T.noModel : T.none;
    // En haut : les séances que tu fais en ce moment, de la plus rentable à la moins rentable.
    $('routines').innerHTML = R.map((r, i) => ({ r, i })).sort((a, b) => (b.r.last.t >= A.since) - (a.r.last.t >= A.since) || (b.i === sel) - (a.i === sel) || b.r.gain - a.r.gain).map(({ r, i }) => card('routine', i, i === sel, esc(r.title), T.exs(Engine.plan(A, r.last).length), r.gain ? T.canGain(T.reps(r.gain)) : T.noGain, r.gain ? 'up' : 'mut')).join('');
  }
  function pick(i, f = null) {
    sel = i; if (!R[i]) return; edit = false;
    base = planOf(R[i]); const w = worst(base); focus = lifts(base).some(e => e.id === f) ? f : w && w.id;
    choices(); list.set(base); chips(); solve(true);
  }
  // Étape 2 : quel exercice compte le plus ?
  function choices() {
    const at = i => i === base.length - 1 ? T.last : T.nth(i + 1);
    $('choices').innerHTML = base.map((e, i) => ({ e, i })).filter(x => x.e.g !== 'autre').sort((a, b) => b.e.was - a.e.was).map(({ e, i }) => card('focus', e.id, e.id === focus, short(e.name), T.doneAt(at(i)), e.was ? T.lostN(T.reps(e.was), e.was) : T.noGain, e.was ? 'dn' : 'mut')).join('');
  }

  // Étape 3 : le nouvel ordre.
  const list = SessionList({ root: $('list'), onMove: (id, to) => { now = Engine.move(now, id, to); manual = true; draw(); }, text: { name: e => short(e.name), grip: e => esc(T.grip(cut(e.name)[0])) } });
  // Exercices de cette séance qui ne sont pas dans la liste : on peut les ajouter, puis les retirer.
  function chips() {
    const r = R[sel], mine = [...picked[r.title] || []], more = Engine.extras(A, r.last, picked[r.title]);
    $('chips').innerHTML = [...mine, ...more].map((n, i) => `<button type="button" class="btn" data-n="${esc(n)}" aria-pressed="${i < mine.length}">${i < mine.length ? '✓' : '+'} ${esc(n)}</button>`).join('');
  }
  $('chips').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const n = b.dataset.n, P = picked[R[sel].title] ??= new Set(); if (!P.delete(n)) P.add(n);
    // Les numéros changent avec la liste : on retrouve la priorité et ton ordre par le nom.
    const top = base.find(x => x.id === focus)?.name, mine = manual && now.map(x => x.name);
    pick(sel, planOf(R[sel]).find(x => x.name === top)?.id); edit = true;
    if (mine) { const rank = x => { const i = mine.indexOf(x.name); return i < 0 ? 1e9 : i; }; now = base.slice().sort((a, b) => rank(a) - rank(b)); manual = true; }
    draw(true); [...$('chips').children].find(x => x.dataset.n === n)?.focus({ preventScroll: true });
  };
  // Rien à gagner sur l'exercice choisi : on ne touche pas à ton ordre.
  function solve(jump) { const f = base.find(e => e.id === focus); now = f && f.was ? Engine.optimise(base, focus) : base; manual = false; draw(jump); }

  function draw(jump) {
    const L = Engine.losses(now), info = {}, D = {}, extra = (picked[R[sel].title] || new Set()).size > 0;
    now.forEach((e, i) => {
      const l = Math.min(e.total, lost(e, L[i].pct)), gain = e.was - l, was = e.total - e.was, is = e.total - l; D[e.id] = { e, gain, i };
      const reps = !e.reps ? T.noReps : gain ? `${was} → ${T.reps(is)}` : T.reps(is);
      info[e.id] = { top: !manual && e.id === focus, sub: `${e.kg ? load1(e.kg) + ' · ' : ''}${reps}${e.ss != null ? ' · superset' : ''}`, gain, val: gain > 0 ? `+${gain}` : gain < 0 ? `−${-gain}` : '=' };
    });
    list.show(now, info, jump);

    const nm = e => esc(cut(e.name)[0]), f = D[focus], all = Object.values(D), changed = now.some((e, i) => e !== base[i]);
    const losers = all.filter(x => x.gain < 0), sum = losers.reduce((n, x) => n - x.gain, 0), same = losers.every(x => x.gain === -1);
    const trade = !losers.length ? T.free : losers.length === 1 ? T.tradeOne(T.reps(sum), nm(losers[0].e)) : same ? T.tradeSame(T.reps(1), losers.length) : T.tradeSum(T.reps(sum), losers.length);
    const w = !manual && f && f.gain > 0 ? f : all.filter(x => x.gain > 0).sort((a, b) => b.gain - a.gain)[0], r = esc(R[sel].title);
    $('h1').innerHTML = manual ? T.mineTitle(r) : changed ? T.newTitle(r) : extra ? T.mineTitle(r) : T.okTitle;
    $('sub').innerHTML = !changed ? extra ? T.added : (f ? T.okText(nm(f.e)) : '') : `${w ? T.tryWin(T.reps(w.gain), nm(w.e)) : T.tryNone} ${trade}`;

    const can = !!(hevy && R[sel].last.rid), ready = changed || extra;
    $('mine').hidden = !demo; $('send').hidden = !can || !ready; $('copy').hidden = demo || can || !ready; $('go3').hidden = [...$('go3').children].every(b => b.hidden);
    $('list').classList.toggle('edit', edit); $('hint').hidden = !edit; $('rare').hidden = !edit || !$('chips').children.length;
    $('edit').textContent = edit ? T.editDone : T.edit; $('edit').setAttribute('aria-pressed', edit); $('again').hidden = edit; $('reset').hidden = !(edit && manual);
    for (const b of document.querySelectorAll('.copy')) b.textContent = T.copy;
    const c = f && A.ex[f.e.name]; $('proof').parentElement.hidden = !c || edit; if (c) { $('proof').textContent = c.sure ? T.proof(T.nSessions(c.n)) : T.proofUnsure(T.nSessions(c.n)); $('proofLink').href = link(c); }
    $('sendT').textContent = T.sendText(R[sel].title); $('sendMsg').textContent = ''; $('sendOk').hidden = false;
  }

  // ---------- La preuve ----------
  const ranked = () => Object.values(A.ex).filter(e => A.shown.has(e.ex)).sort((a, b) => a.est - b.est), link = e => '#preuve/' + encodeURIComponent(e.ex);
  // Une ligne « après n séries » : les reps faites, puis les reps perdues.
  const repRow = (n, total, gone) => `<div><span>${n ? T.rowAfter(n) : T.rowFresh}</span><span class="dots" aria-hidden="true">${'<i class="dot on"></i>'.repeat(total - gone)}${'<i class="dot lost"></i>'.repeat(gone)}</span><b>${T.reps(total - gone)}</b></div>`;
  function proof() {
    const o = A.order, S = A.ses, li = a => a.map(s => `<li>${esc(s)}</li>`).join('');
    const clear = o && o.sure && o.est < 0;
    $('fxT').innerHTML = clear ? T.fxTitle : !o || !o.sure ? T.fxTitleNone : T.fxTitleGain;
    $('fxS').textContent = T.stepsSub(T.nSessions(S.length)); $('steps').hidden = $('fxS').hidden = !clear;
    if (clear) $('steps').innerHTML = [0, 6, 12].map(n => repRow(n, 10, Math.round(Engine.repsFor(o.est * n, 10)))).join('');
    const L = ranked(), reps = e => Math.max(0, -e.est) * SPAN / 100 * 40, max = Math.max(1, ...L.map(reps));
    $('exs').innerHTML = L.map(e => `<li><a href="${esc(link(e))}" class="${e.sure ? '' : 'unsure'}"><strong>${short(e.ex)}</strong><span class="gauge"><i style="width:${reps(e) / max * 100}%"></i></span><b>${e.sure ? `−${num(reps(e))} rep${reps(e) >= 2 ? 's' : ''}` : T.unsureTag}</b></a></li>`).join('') || `<li>${T.exNone}</li>`;
    const aside = new Set(A.pts.map(o => o.ex).filter(n => !A.shown.has(n))).size; $('aside').hidden = !aside; $('aside').textContent = T.aside(aside);
    $('others').innerHTML = [[A.rest, 1], [A.late, 2]].map(([e, i]) => `<p><strong>${T.fx[i][0]}</strong><span>${T.fx[i][1]}</span><b>${!e ? T.fxFew : e.sure ? T.fxSure(pct(e.est)) : T.fxUnsure}</b></p>`).join('');
    $('how').innerHTML = li(T.how);
    $('lim').innerHTML = li([...T.lim, A.splits.length ? T.splitFound(A.splits.map(s => `${s.name} (${s.parts.map(p => T.around(load1(p.kg))).join(', ')})`).join(' ; ')) : T.split]);
  }
  let shownEx = null;
  function detail(name) {
    const e = A.ex[name], box = $('detail'); shownEx = e || null; box.hidden = !e; $('overview').hidden = !!e; if (!e) return;
    const L = A.pts.filter(o => o.key === e.k), end = L[L.length - 1], cost = Math.min(0, e.est);
    // Même point de départ que l'écran « Ma séance » quand l'exercice y figure.
    const h = base.find(x => x.name === e.ex) || { kg: end.kg, reps: end.reps, total: Math.min(30, Math.round(end.reps) + Math.round(Engine.repsFor(cost * end.prior, end.reps))) };
    const steps = Math.max(...L.map(o => o.prior)) >= 9 ? [0, 6, 12] : [0, 3, 6], gone = n => Math.min(h.total, Math.round(Engine.repsFor(cost * n, h.reps)));
    // Deux groupes de séances aussi équilibrés que possible : exercice fait tôt, exercice fait tard.
    const P = [...new Set(L.map(o => o.prior))].sort((x, y) => x - y), cut = P.slice(0, -1).reduce((m, p) => { const d = Math.abs(2 * L.filter(o => o.prior <= p).length - L.length); return d < m.d ? { p, d } : m; }, { p: P[0], d: Infinity }).p;
    const group = (G, title) => { const k = G.filter(o => o.r >= 0).length, q = G.map(o => o.prior); return `<div class="week"><p><strong>${title}</strong>, ${T.range(Math.min(...q), Math.max(...q))}</p><p class="score">${T.score(k, G.length)}</p><div class="tiles" aria-hidden="true">${'<i></i>'.repeat(k)}${'<i class="bad"></i>'.repeat(G.length - k)}</div></div>`; };
    const v0 = Engine.trend(L, L[0].t), v1 = Engine.trend(L, end.t), dv = v1 - v0, big = Math.abs(dv) / v0 > .02;
    box.innerHTML = `<h1>${short(e.ex)}</h1><p class="lead">${e.sure ? T.exSure : e.est < 0 ? T.exUnsure : T.exNo}</p>
      <h2>${h.kg ? T.g1(load1(h.kg)) : T.g1body}</h2><p class="fine">${T.g1d}</p><div class="steps">${steps.map(n => repRow(n, h.total, gone(n))).join('')}</div>
      <h2>${T.g2}</h2><p class="fine">${T.g2d}</p>${group(L.filter(o => o.prior <= cut), T.early)}${group(L.filter(o => o.prior > cut), T.late2)}<p class="legend plain"><i class="tile"></i><span>${T.good}</span><i class="tile bad"></i><span>${T.bad}</span></p>
      <h2>${!big ? T.g3flat : dv > 0 ? T.g3up(load1(dv)) : T.g3down(load1(-dv))}</h2><p class="fine">${T.g3d}</p><div class="chart" id="c2"></div>
      <details id="deep"><summary>${T.more}</summary><p class="fine">${T.ch1d}</p><div class="chart" id="c1"></div></details>
      <p class="proof"><a class="link" href="#preuve">${T.allEx}</a></p>`;
    $('deep').ontoggle = () => plot(e); plot(e);
  }
  function plot(e) {
    const L = A.pts.filter(o => o.key === e.k), when = o => day(o.t, { day: 'numeric', month: 'long', year: 'numeric' });
    if ($('c2') && $('c2').clientWidth) Charts.progress($('c2'), L, { k: K(), weight: v => load1(v), month: t => day(t, { month: 'short' }), trend: t => Engine.trend(L, t), label: esc(T.g3d), tip: o => `<b>${when(o)}</b>${load1(o.kg)} × ${o.reps}` });
    if ($('c1') && $('c1').clientWidth) Charts.fatigue($('c1'), L, e, { pct: v => pct(v, v % 1 ? 1 : 0), xlabel: T.ch1x, label: esc(T.ch1), tip: o => `<b>${when(o)}</b>${load1(o.kg)} × ${o.reps}<br>${T.tipPrior(o.prior)}<br>${T.tipDev(pct(o.r))}` });
  }

  // ---------- Événements ----------
  $('theme').onclick = Theme.toggle; addEventListener('themechange', theme);
  $('routines').onchange = e => pick(+e.target.value);
  $('choices').onchange = e => { focus = +e.target.value; edit = false; solve(true); };
  $('edit').onclick = () => { edit = !edit; draw(); };
  $('reset').onclick = () => { solve(); $('edit').focus(); };
  for (const b of document.querySelectorAll('.copy')) b.onclick = () => { const say = s => { b.textContent = s; clearTimeout(b.t); b.t = setTimeout(() => b.textContent = T.copy, 2000); }, txt = now.map((e, i) => `${i + 1}. ${e.name}`).join('\n'); (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => say(T.copied), () => say(T.copyFail)); };
  $('lang').onclick = () => { lang = lang === 'fr' ? 'en' : 'fr'; store.set(LANG, lang); T = I18N[lang]; $('msg').textContent = ''; if (demo) { const at = [sel, focus]; if (location.hash.includes('/')) location.hash = 'preuve'; loadDemo(); sel = at[0]; focus = at[1]; } render(true); };
  $('csv').onchange = e => { read(e.target.files[0]); e.target.value = ''; };
  $('wipe').onclick = () => { store.del(KEY); $('importer').hidePopover(); location.hash = 'seance'; loadDemo(); };
  addEventListener('hashchange', e => { before = new URL(e.oldURL).hash; route(); scrollTo(0, 0); document.querySelector('main > section:not([hidden]) h1')?.focus({ preventScroll: true }); });
  const files = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  addEventListener('dragover', e => { if (files(e)) { e.preventDefault(); $('veil').hidden = false; } });
  addEventListener('dragleave', e => { if (!e.relatedTarget) $('veil').hidden = true; });
  addEventListener('drop', e => { $('veil').hidden = true; if (files(e)) { e.preventDefault(); read(e.dataTransfer.files[0]); } });
  let rs; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => shownEx && plot(shownEx), 120); });

  $('sendOk').onclick = send;
  $('logout').onclick = async () => { try { await api('logout', {}); } catch (e) { return tell(why(e)); } $('importer').hidePopover(); location.hash = 'seance'; start(); };

  function start() { const saved = restore(); try { if (saved) load(saved, false); else loadDemo(); } catch { loadDemo(); } }
  // Après un rechargement, les choix faits sont perdus : on repart de la première étape.
  if (/^#(choix|ordre)$/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  start();
  const back = new URLSearchParams(location.search).get('hevy');
  if (back) { history.replaceState(null, '', location.pathname + location.hash); tell(T.login[back] || T.login.erreur); }
  else if (/(^|; )ff_on=1/.test(document.cookie)) sync();
}
