/* Séances et muscles de l'utilisateur connecté, réduits à ce que l'analyse utilise. Aucune note n'est transmise. */
const H = require('./_hevy.js');
module.exports = H.route('GET', async (req, res) => {
  const tok = await H.access(req, res);
  const [W, T, U] = await Promise.all([
    H.pages(tok, '/v1/workouts', 'workouts', 10, 120), // 1 200 dernières séances
    H.pages(tok, '/v1/exercise_templates', 'exercise_templates', 100, 20),
    H.hevy(tok, '/v1/user/info').catch(e => { if (e.status === 401) throw e; return {}; }),
  ]);
  const names = [], ix = new Map(), id = s => { s = String(s ?? ''); if (!ix.has(s)) { ix.set(s, names.length); names.push(s); } return ix.get(s); };
  const rows = [], used = {}, by = new Map(T.map(t => [t.id, t]));
  for (const w of W) {
    const t = Date.parse(w.start_time); if (!Number.isFinite(t)) continue;
    for (const e of w.exercises || []) {
      const x = by.get(e.exercise_template_id); if (x) used[e.title] = [x.primary_muscle_group, (x.secondary_muscle_groups || []).length];
      for (const s of e.sets || []) rows.push([t, id(w.title), id(e.title), id(s.type), s.weight_kg || 0, s.reps || 0, e.superset_id ?? null, id(w.routine_id), id(e.exercise_template_id)]);
    }
  }
  const u = U.data || U;
  H.json(res, 200, { user: u.username || '', lb: u.weight_unit === 'lbs', names, rows, muscles: used });
});
