/* Crée dans Hevy une copie de la routine, dans le nouvel ordre, avec les exercices ajoutés dans l'app. L'originale n'est jamais modifiée. */
const H = require('./_hevy.js');

// Range les exercices de la routine selon `order` (ids de modèles). Un exercice inconnu reste derrière son voisin ; un superset reste groupé.
function reorder(exs, order) {
  const units = [], seen = new Map();
  for (const e of exs) { const k = e.superset_id; if (k != null && seen.has(k)) seen.get(k).push(e); else { const u = [e]; units.push(u); if (k != null) seen.set(k, u); } }
  const at = e => order.indexOf(e.exercise_template_id); let last = -1;
  const ranked = units.map((u, i) => { const r = u.map(at).filter(x => x >= 0), k = r.length ? Math.min(...r) : last; last = k; u.sort((a, b) => (at(a) < 0 ? 1e9 : at(a)) - (at(b) < 0 ? 1e9 : at(b))); return { u, k, i, extra: !r.length }; });
  return ranked.sort((a, b) => a.k - b.k || a.extra - b.extra || a.i - b.i).flatMap(x => x.u);
}
const set = s => ({ type: s.type, weight_kg: s.weight_kg ?? null, reps: s.reps ?? null, distance_meters: s.distance_meters ?? null, duration_seconds: s.duration_seconds ?? null, custom_metric: s.custom_metric ?? null, ...(s.rep_range && { rep_range: s.rep_range }) });
const exercise = e => ({ exercise_template_id: e.exercise_template_id, superset_id: e.superset_id ?? null, rest_seconds: e.rest_seconds ?? null, pinned_notes: (e.pinned_notes || []).map(n => ({ content: n.content })), sets: (e.sets || []).map(set) });

// Exercices affichés mais absents de la routine : créés avec les séries, la charge et les reps de la dernière fois.
const num = (x, max) => typeof x === 'number' && x > 0 && x <= max ? x : null;
function missing(exs, order, add) {
  const has = new Set(exs.map(e => e.exercise_template_id)), out = [];
  for (const id of order) {
    const a = add && Object.hasOwn(add, id) && add[id]; if (!a || has.has(id) || !/^[\w-]{1,64}$/.test(id)) continue;
    has.add(id); const n = Math.min(20, Math.max(1, Math.round(num(a.sets, 1000) || 1)));
    out.push({ exercise_template_id: id, sets: Array.from({ length: n }, () => ({ type: 'normal', weight_kg: num(a.kg, 2000), reps: num(a.reps, 1000) })) });
  }
  return out;
}

module.exports = H.route('POST', async (req, res) => {
  const { id, order, add } = await H.body(req);
  if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id) || !Array.isArray(order) || !order.length || order.length > 60 || order.some(x => typeof x !== 'string')) throw new H.Fail(400, 'format');
  const tok = await H.access(req, res), g = await H.hevy(tok, '/v1/routines/' + id), r = g.routine || g;
  if (!r.exercises || !r.exercises.length) throw new H.Fail(404, 'absent');
  const title = `${r.title} (Fresh First)`;
  await H.hevy(tok, '/v1/routines', { routine: { title, folder_id: r.folder_id ?? null, notes: r.notes || '', exercises: reorder([...r.exercises, ...missing(r.exercises, order, add)], order).map(exercise) } });
  H.json(res, 200, { title });
});
module.exports.reorder = reorder;
