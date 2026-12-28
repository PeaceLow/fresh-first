/* Sportif inventé : 8 mois de séances simulées, avec une vraie perte de 0,6 % par série déjà faite. Sert de démo et de test du moteur. */
const DEMO_EN = {
  'Développé Couché (Barre)': 'Bench Press (Barbell)', 'Écarté (Machine)': 'Chest Fly (Machine)', 'Développé Épaules Assis (Machine)': 'Seated Shoulder Press (Machine)',
  'Élévation Latérale (Poulie)': 'Lateral Raise (Cable)', 'Extension Triceps Poulie Haute': 'Triceps Pushdown', 'Rowing Assis (Machine)': 'Seated Row (Machine)',
  'Tirage Poitrine (Poulie)': 'Lat Pulldown (Cable)', 'Curl Pupitre (Machine)': 'Preacher Curl (Machine)', 'Curl Marteau (Haltère)': 'Hammer Curl (Dumbbell)',
  'Presse à Cuisses': 'Leg Press', 'Extension Jambes (Machine)': 'Leg Extension (Machine)', 'Leg Curl Allongé (Machine)': 'Lying Leg Curl (Machine)', 'Extension Mollets Debout (Machine)': 'Standing Calf Raise (Machine)',
};
function demoSets(seed = 4, cost = 0.006, end = new Date(2026, 11, 27), lang = 'fr') {
  const r = Engine.rng(seed), gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const D = {
    Push: [['Développé Couché (Barre)', 62, 3], ['Écarté (Machine)', 55, 3], ['Développé Épaules Assis (Machine)', 38, 3], ['Élévation Latérale (Poulie)', 9, 3], ['Extension Triceps Poulie Haute', 27, 3]],
    Pull: [['Rowing Assis (Machine)', 52, 3], ['Tirage Poitrine (Poulie)', 58, 3], ['Curl Pupitre (Machine)', 30, 3], ['Curl Marteau (Haltère)', 14, 2]],
    Legs: [['Presse à Cuisses', 140, 3], ['Extension Jambes (Machine)', 48, 3], ['Leg Curl Allongé (Machine)', 36, 3], ['Extension Mollets Debout (Machine)', 50, 3]],
    Upper: [['Développé Couché (Barre)', 62, 3], ['Tirage Poitrine (Poulie)', 58, 3], ['Écarté (Machine)', 55, 2], ['Rowing Assis (Machine)', 52, 2], ['Élévation Latérale (Poulie)', 9, 2], ['Curl Pupitre (Machine)', 30, 2], ['Extension Triceps Poulie Haute', 27, 2]],
  };
  const names = ['Push', 'Pull', 'Legs', 'Upper'], sets = [], N = 136;
  for (let i = 0; i < N; i++) {
    const back = Math.round((N - 1 - i) * 1.78), d = new Date(end.getFullYear(), end.getMonth(), end.getDate() - back, 16 + Math.floor(r() * 6), Math.floor(r() * 60));
    const title = names[i % 4], L = D[title].slice(), done = {}, form = gauss() * 0.018;
    // Machine prise : l'ordre change un peu, comme dans la vraie vie.
    if (i < N - 4) for (let k = 0; k < 2; k++) if (r() < 0.6) { const j = Math.floor(r() * (L.length - 1)); [L[j], L[j + 1]] = [L[j + 1], L[j]]; }
    for (const [ex, base, n] of L) {
      const g = Engine.muscle(ex), prior = Object.entries(done).reduce((s, [m, c]) => s + (Engine.linked(g, m) ? c : 0), 0);
      const max = base * 1.33 * (0.8 + 0.2 * i / N) * Math.exp(form + gauss() * 0.03 - cost * prior), step = base > 40 ? 2.5 : 1;
      sets.push({ t: d.getTime(), title, ex, type: 'warmup', kg: Math.round(base * 0.5 / step) * step, reps: 12 });
      for (let k = 0; k < n; k++) { const kg = Math.max(step, Math.round(max / 1.36 / step) * step); sets.push({ t: d.getTime(), title, ex, type: 'normal', kg, reps: Math.max(4, Math.round(30 * (max / kg - 1)) - k) }); }
      done[g] = (done[g] || 0) + n;
    }
  }
  if (lang === 'en') for (const s of sets) s.ex = DEMO_EN[s.ex];
  return sets;
}
if (typeof module !== 'undefined') module.exports = demoSets;
