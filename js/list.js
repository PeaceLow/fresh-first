/* La séance : une seule liste, un rond par rep. Les lignes glissent quand l'ordre change, les reps perdues se remplissent. */
function SessionList({ root, onMove, onPick, text }) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let order = [], rows = {}, y = {}, goal = {}, drag = null, raf = 0, prev = 0, pitch = 1;
  const measure = () => { const li = root.firstElementChild; if (li) { pitch = li.offsetHeight; root.style.height = order.length * pitch + 'px'; } };

  function set(list) {
    order = list; rows = {}; y = {}; drag = null;
    root.innerHTML = list.map(e => `<li data-id="${e.id}"><button type="button" class="pick" aria-label="${text.pick(e)}"${e.g === 'autre' ? ' disabled' : ''}><span class="pos"></span><span class="nm"><b>${text.name(e)}</b><small></small></span><span class="dots" aria-hidden="true">${'<i class="dot"></i>'.repeat(e.total)}</span><span class="val"></span></button><button type="button" class="grip" aria-label="${text.grip(e)}"><svg><use href="#i-grip"/></svg></button></li>`).join('');
    list.forEach((e, i) => { const li = root.children[i]; rows[e.id] = { li, pos: li.querySelector('.pos'), sub: li.querySelector('small'), val: li.querySelector('.val'), dots: li.querySelectorAll('.dot') }; });
  }
  // info[id] = { lost, gain, after, sub, val, focus }. Après : une rep déjà perdue avant n'est plus dessinée, seul le changement est coloré.
  function show(list, info, jump) {
    order = list; measure();
    list.forEach((e, i) => {
      const r = rows[e.id], f = info[e.id]; goal[e.id] = i * pitch; if (jump || !(e.id in y)) y[e.id] = goal[e.id];
      r.pos.textContent = i + 1; r.sub.textContent = f.sub; r.val.textContent = f.val; r.val.className = 'val ' + (f.gain > 0 ? 'up' : 'dn');
      r.li.classList.toggle('focus', f.focus);
      const on = e.total - f.lost, won = Math.max(0, f.gain), old = f.after ? on + Math.max(0, -f.gain) : e.total; r.dots.forEach((d, k) => { d.className = 'dot ' + (k >= old ? 'old' : k >= on ? 'lost' : k >= on - won ? 'on won' : 'on'); d.style.transitionDelay = jump ? '' : Math.max(0, k - on + won) * 90 + 220 + 'ms'; });
    });
    if (!drag) settle(); run();
  }
  // L'ordre du DOM suit l'ordre affiché, pour le clavier et les lecteurs d'écran.
  function settle() {
    if (order.every((e, i) => root.children[i] === rows[e.id].li)) return;
    const f = document.activeElement, keep = root.contains(f); order.forEach(e => root.append(rows[e.id].li)); if (keep) f.focus({ preventScroll: true });
  }
  const paint = () => { for (const e of order) rows[e.id].li.style.transform = `translateY(${y[e.id]}px)`; };
  function run() { if (!raf) { prev = performance.now(); raf = requestAnimationFrame(tick); } }
  function tick(t) {
    const k = calm.matches ? 1 : 1 - Math.exp(-Math.min(50, t - prev) / 95); prev = t; let busy = false;
    for (const e of order) { if (drag && drag.id === e.id) continue; const d = goal[e.id] - y[e.id]; if (Math.abs(d) > .4 && k < 1) { y[e.id] += d * k; busy = true; } else y[e.id] = goal[e.id]; }
    paint(); raf = busy ? requestAnimationFrame(tick) : 0;
  }
  const idOf = el => +el.closest('li').dataset.id, posOf = id => order.findIndex(e => e.id === id);
  const move = (id, to) => { to = Math.max(0, Math.min(order.length - 1, to)); if (to !== posOf(id)) onMove(id, to); };

  root.addEventListener('click', e => { const b = e.target.closest('.pick'); if (b) onPick(idOf(b)); });
  root.addEventListener('pointerdown', e => {
    const g = e.target.closest('.grip'); if (!g || e.button) return;
    const id = idOf(g); drag = { id, off: e.clientY - y[id] + scrollY, ptr: e.pointerId, to: posOf(id) }; g.setPointerCapture(e.pointerId); rows[id].li.classList.add('drag');
  });
  root.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.ptr) return;
    y[drag.id] = Math.max(-10, Math.min((order.length - 1) * pitch + 10, e.clientY + scrollY - drag.off)); paint();
    const to = Math.round(y[drag.id] / pitch); if (to !== drag.to) { drag.to = to; move(drag.id, to); }
  });
  const drop = e => { if (!drag || e.pointerId !== drag.ptr) return; rows[drag.id].li.classList.remove('drag'); drag = null; settle(); run(); };
  root.addEventListener('pointerup', drop); root.addEventListener('pointercancel', drop);
  root.addEventListener('keydown', e => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!d || !e.target.closest('.grip')) return; e.preventDefault(); const id = idOf(e.target); move(id, posOf(id) + d); });
  new ResizeObserver(() => { if (!order.length || !root.offsetWidth) return; measure(); order.forEach((e, i) => { goal[e.id] = i * pitch; if (!drag) y[e.id] = goal[e.id]; }); paint(); }).observe(root.parentElement);
  return { set, show };
}
