/* Thème clair ou sombre. Chargé avant l'affichage, pour éviter un éclair blanc. Sans choix de ta part, il suit l'appareil. */
{
  const KEY = 'fresh-first-theme', root = document.documentElement, night = matchMedia('(prefers-color-scheme: dark)');
  let mine = null; try { mine = localStorage.getItem(KEY); } catch { /* stockage bloqué */ }
  const now = () => mine === 'dark' || mine === 'light' ? mine : night.matches ? 'dark' : 'light';
  function paint() { root.dataset.theme = now(); document.querySelector('meta[name=theme-color]')?.setAttribute('content', now() === 'dark' ? '#0d1a22' : '#ffffff'); dispatchEvent(new Event('themechange')); }
  night.addEventListener('change', paint);
  addEventListener('storage', e => { if (e.key === KEY) { mine = e.newValue; paint(); } });
  // Revenir au thème de l'appareil efface le choix : l'app recommence à le suivre.
  globalThis.Theme = { now, toggle() { const t = now() === 'dark' ? 'light' : 'dark'; mine = t === (night.matches ? 'dark' : 'light') ? null : t; try { mine ? localStorage.setItem(KEY, mine) : localStorage.removeItem(KEY); } catch { /* stockage bloqué */ } paint(); } };
  paint();
}
