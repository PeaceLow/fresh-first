/* Graphiques SVG de la page du détail du calcul. */
const Charts = (() => {
  const ticks = (lo, hi, n) => { const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 5, 10].map(m => m * p).find(s => s >= raw), out = []; for (let v = Math.ceil(lo / s) * s; v <= hi + 1e-9; v += s) out.push(+v.toFixed(6)); return out; };

  // Infobulle : le point le plus proche du pointeur.
  function hover(box, P, html) {
    const svg = box.querySelector('svg'), tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; box.append(tip);
    const dots = svg.querySelectorAll('.dot'); let on = -1;
    const off = () => { if (on >= 0) dots[on].classList.remove('on'); on = -1; tip.hidden = true; };
    svg.onpointermove = svg.onpointerdown = e => {
      const r = svg.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let b = -1, d = 40 ** 2;
      P.forEach((p, i) => { const q = (p.x - x) ** 2 + (p.y - y) ** 2; if (q < d) { d = q; b = i; } });
      if (b === on) return; off(); if (b < 0) return;
      on = b; dots[b].classList.add('on'); tip.innerHTML = html(b); tip.hidden = false;
      const w = tip.offsetWidth, h = tip.offsetHeight;
      tip.style.transform = `translate(${Math.max(0, Math.min(r.width - w, P[b].x - w / 2))}px, ${P[b].y - h - 12 < -20 ? P[b].y + 12 : P[b].y - h - 12}px)`;
    };
    svg.onpointerleave = off;
  }

  // Écart à la tendance selon les séries déjà faites, avec la pente estimée et sa fourchette.
  function fatigue(box, L, c, o) {
    const W = box.clientWidth, H = box.clientHeight, m = { l: 46, r: 8, t: 8, b: 38 };
    const x0 = Math.min(...L.map(p => p.prior)), xm = Math.max(x0 + 2, ...L.map(p => p.prior)), ym = Math.min(16, Math.max(6, ...L.map(p => Math.abs(p.r))));
    const X = v => m.l + 8 + (v - x0) / (xm - x0) * (W - m.l - m.r - 16), Y = v => m.t + (ym - Math.max(-ym, Math.min(ym, v))) / (2 * ym) * (H - m.t - m.b);
    const n = L.length, mx = L.reduce((s, p) => s + p.prior, 0) / n, my = L.reduce((s, p) => s + p.r, 0) / n, line = (b, x) => Y(my + b * (x - mx));
    // Léger décalage horizontal pour que les points superposés restent visibles.
    const P = L.map((p, i) => ({ x: X(p.prior) + ((i * 7) % 5 - 2) * Math.min(2.4, W / (xm - x0) / 14), y: Y(p.r) })), cls = c.sure ? ' sure' : '';
    const xs = Array.from({ length: 13 }, (_, i) => x0 + i * (xm - x0) / 12), edge = f => xs.map(x => [X(x), f(line(c.lo, x), line(c.hi, x))]);
    const xt = ticks(x0, xm, Math.min(8, xm - x0)).filter(Number.isInteger);
    box.innerHTML = `<svg role="img" aria-label="${o.label}">${ticks(-ym, ym, 5).map(v => `<line class="${v ? 'grid' : 'zero'}" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${m.l - 8}" y="${Y(v) + 4}" text-anchor="end">${o.pct(v)}</text>`).join('')}
      ${xt.map(v => `<text x="${X(v)}" y="${H - m.b + 18}" text-anchor="middle">${v}</text>`).join('')}<text x="${(m.l + W - m.r) / 2}" y="${H - 3}" text-anchor="middle">${o.xlabel}</text>
      <path class="band${cls}" d="M${edge(Math.min).map(p => p.join()).join('L')}L${edge(Math.max).reverse().map(p => p.join()).join('L')}Z"/>
      ${P.map(p => `<circle class="dot plain" cx="${p.x}" cy="${p.y}" r="4"/>`).join('')}
      <path class="fit${cls}" d="M${X(x0)},${line(c.est, x0)}L${X(xm)},${line(c.est, xm)}"/></svg>`;
    hover(box, P, i => o.tip(L[i]));
  }

  // Force au fil du temps : une courbe, le départ et l'arrivée écrits dessus. Les séances restent en fond.
  function progress(box, L, o) {
    const W = box.clientWidth, H = box.clientHeight, m = { l: 10, r: 10, t: 40, b: 30 }, V = L.map(p => Math.exp(p.y));
    const t0 = L[0].t, t1 = L[L.length - 1].t, lo = Math.min(...V), hi = Math.max(...V);
    const X = t => m.l + (t - t0) / (t1 - t0 || 1) * (W - m.l - m.r), Y = v => m.t + (hi - v) / (hi - lo || 1) * (H - m.t - m.b);
    const P = L.map((p, i) => ({ x: X(p.t), y: Y(V[i]) })), C = Array.from({ length: 61 }, (_, i) => { const t = t0 + (t1 - t0) * i / 60, v = o.trend(t); return v && { x: X(t), y: Y(v), v }; }).filter(Boolean), a = C[0], b = C[C.length - 1];
    const mark = (p, end) => `<circle class="end" cx="${p.x}" cy="${p.y}" r="7"/><text class="big" x="${end ? W - 2 : 2}" y="${Math.max(22, p.y - 18)}" text-anchor="${end ? 'end' : 'start'}">${o.weight(p.v)}</text>`;
    box.innerHTML = `<svg role="img" aria-label="${o.label}"><line class="grid" x1="0" x2="${W}" y1="${H - m.b + 6}" y2="${H - m.b + 6}"/>${P.map(p => `<circle class="dot faint" cx="${p.x}" cy="${p.y}" r="4"/>`).join('')}
      <path class="trend" d="M${C.map(p => p.x + ',' + p.y).join('L')}"/>${mark(a)}${mark(b, true)}<text x="2" y="${H - 5}">${o.month(t0)}</text><text x="${W - 2}" y="${H - 5}" text-anchor="end">${o.month(t1)}</text></svg>`;
    hover(box, P, i => o.tip(L[i]));
  }
  return { fatigue, progress };
})();
