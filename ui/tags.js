// Obrażenia nad kółkami zalockowanych celów. Pozycje kółek ustala użytkownik dwoma pierścieniami:
// pierwszy = środek pierwszego kółka, drugi = odstęp i kierunek rzędu.
const $ = i => document.getElementById(i), el = (c, t) => { const e = document.createElement('div'); if (c) e.className = c; if (t !== undefined) e.textContent = t; return e; };
let S, open = {}, pins = {}, snap = null, slots = [], els = new Map(), goneAt = new Map(), seen = 0, drag = null, zk = '';
const A = () => S.anchor || { x: Math.round(innerWidth * .6), y: 130, dx: -112, dy: 0 }, F = () => S.foes || { x: Math.round(innerWidth * .62), y: 260 };
const pitch = () => Math.max(50, Math.hypot(A().dx, A().dy)), rad = () => pitch() * .42, at = i => ({ x: A().x + A().dx * i, y: A().y + A().dy * i });
const near = (x, y) => { for (let i = 0; i < 10; i++) { const p = at(i); if (Math.hypot(p.x - x, p.y - y) < pitch() * .5) return i; } return -1; };
const state = s => { S = s.settings; open = s.unlocked; pins = s.pins; document.body.classList.toggle('open', open.tags); $('f').classList.toggle('open', open.foes); $('f').classList.toggle('brk', open.foes); document.documentElement.style.setProperty('--op', S.opacity); render(); };
api.on('state', state); api.call('init').then(state);
api.on('tick', s => { if (snap && s && snap.id !== s.id) { slots = []; goneAt.clear(); seen = 0; } snap = s; if (S) { render(); floats(); } });
api.on('pinat', p => { const i = near(p.x, p.y); i >= 0 ? assign(p.name, i) : api.call('pin', p.name, { x: p.x, y: p.y }); });
$('lock').onclick = () => api.call('lock', 'tags', !open.tags); $('flock').onclick = () => api.call('lock', 'foes', !open.foes); $('x').onclick = () => api.call('win', 'tags', false); $('fx').onclick = () => api.call('win', 'tagsIncoming', false);
function assign(n, i) { const from = slots.indexOf(n); while (slots.length <= i) slots.push(null); if (from >= 0) slots[from] = slots[i]; slots[i] = n; if (pins[n]) { delete pins[n]; api.call('pin', n, null); } render(); }
function render() {
  const now = snap ? snap.now : 0, all = snap ? snap.ships : [], live = [];
  for (const x of all) { if (!x.lastOut) continue; if (!x.gone) goneAt.delete(x.name); else if (!goneAt.has(x.name)) goneAt.set(x.name, now); if (S.tags && !(goneAt.has(x.name) && now - goneAt.get(x.name) > 2500)) live.push(x); }
  const by = new Map(live.map(x => [x.name, x]));
  // Gdy cel znika, gra zsuwa kółka w stronę pierwszego, więc robimy to samo. Luki ustawione ręcznie zostają.
  slots = slots.filter(n => n === null || (by.has(n) && !pins[n])); while (slots.length && slots[slots.length - 1] === null) slots.pop();
  for (const x of live.sort((a, b) => a.first - b.first)) if (!pins[x.name] && !slots.includes(x.name)) { const i = slots.indexOf(null); i < 0 ? slots.push(x.name) : slots[i] = x.name; }
  const W = pitch() - 6, want = new Map(); for (const [n, p] of Object.entries(pins)) if (by.has(n)) want.set(n, { ...p, pin: true }); slots.slice(0, 10).forEach((n, i) => { if (n) { const p = at(i); want.set(n, { x: p.x, y: p.y - rad() - 5 }); } });
  for (const [n, e] of els) if (!want.has(n)) { e.remove(); els.delete(n); }
  for (const [n, w] of want) {
    let e = els.get(n); if (!e) { e = el('tag'); e.dataset.n = n; e.innerHTML = '<div class=n></div><b class=o></b><div class=t><span class=tt></span><span class=ii><i class=k style="--c:var(--in)"></i><i class=iv style="font-style:normal"></i></span></div>'; $('l').append(e); els.set(n, e); }
    const x = by.get(n), q = c => e.querySelector(c); e.className = 'tag' + (w.pin ? ' pin' : '') + (x.gone ? ' gone' : ''); e.style.width = Math.max(84, W) + 'px';
    q('.n').textContent = x.name; q('.o').textContent = fmt(x.out); q('.tt').textContent = x.gone ? 'off grid' : 'total ' + fmt(x.totalOut); q('.ii').hidden = x.in < 1; q('.iv').textContent = fmt(x.in);
    if (drag && drag.e === e) continue; const h = e.offsetHeight; e.pos = { x: w.x, y: Math.max(h * S.scale + 2, w.y) }; e.style.transform = `translate(${w.x - e.offsetWidth / 2}px,${e.pos.y - h}px) scale(${S.scale})`;
  }
  const g = $('g'); if (!g.children.length) for (let i = 0; i < 7; i++) { const e = el('ring' + (i < 2 ? ' a' : ''), i === 0 ? 'target 1' : i === 1 ? 'target 2' : i + 1); e.dataset.i = i; g.append(e); }
  const r = rad(); [...g.children].forEach((e, i) => { const p = at(i); e.hidden = !S.tags; e.style.cssText = `left:${p.x - r}px;top:${p.y - r}px;width:${2 * r}px;height:${2 * r}px`; });
  const s = A().dx < 0 ? 1 : -1; $('h').hidden = !S.tags; $('h').style.left = (s > 0 ? A().x + r + 6 : A().x - r - 48) + 'px'; $('h').style.top = A().y - 10 + 'px';
  const foes = all.filter(x => now - x.last < 15000 && (x.in > 0 || x.tackle || x.neut)).sort((a, b) => b.in - a.in || b.totalIn - a.totalIn).slice(0, 6), max = Math.max(1, ...foes.map(x => x.in)), f = $('f'); f.hidden = !S.tagsIncoming; f.classList.toggle('on', !!foes.length || open.foes); f.style.left = F().x + 'px'; f.style.top = F().y + 'px'; f.style.transform = `scale(${S.scale})`;
  $('fr').replaceChildren(...foes.map(x => { const e = el('r'), sp = (t, c, tag = 'span') => { const y = document.createElement(tag); y.textContent = t; if (c) y.className = c; e.append(y); }; sp(x.name); sp(fmt(x.in), '', 'b'); sp(x.ship || 'NPC', '', 'small'); sp([x.tackle && 'tackle', x.neut && 'neut', x.jam && 'jam'].filter(Boolean).join(' '), 'e', 'small'); const b = el('bar'); b.style.setProperty('--p', x.in / max * 100 + '%'); e.append(b); return e; }));
  const sel = ['#lock', '#flock']; if (open.tags) sel.push('#x', '.ring.a', '.tag'); if (open.foes) sel.push('#f');
  const z = [...document.querySelectorAll(sel.join())].filter(e => e.offsetParent !== null || e.offsetWidth).map(e => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round); }), k = JSON.stringify(z); if (k !== zk) { zk = k; api.call('zones', 'tags', z); }
}
function floats() {
  const fresh = snap ? snap.hits.filter(h => h.id > seen) : []; if (fresh.length) seen = Math.max(...fresh.map(h => h.id)); if (!S.floats) return; const g = new Map();
  for (const h of fresh) if (h.dir === 'out') { const v = g.get(h.name) || { a: 0, m: 0 }; h.type === 'miss' ? v.m++ : v.a += h.amount; g.set(h.name, v); }
  for (const [n, v] of g) { const e = els.get(n); if (!e || !e.pos) continue; const f = el('f', v.a ? fmt(v.a) : 'miss'), top = e.pos.y - e.offsetHeight * S.scale; const side = top < 40; f.style.cssText = `left:${side ? e.pos.x + e.offsetWidth * S.scale / 2 - 8 : e.pos.x}px;top:${top - (side ? -14 : 20)}px;font-size:${(v.a ? Math.min(20, 14 + Math.sqrt(v.a) / 8) : 12) * S.scale}px;color:${v.a ? '#a9d5e4' : '#87939a'}`; document.body.append(f); setTimeout(() => f.remove(), 1150); }
}
addEventListener('pointerdown', ev => { if (ev.target.closest('.lock')) return; const t = open.tags && ev.target.closest('.tag'), r = open.tags && ev.target.closest('.ring.a'), f = open.foes && ev.target.closest('#f'); if (!t && !r && !f) return;
  drag = t ? { e: t, dx: ev.clientX - t.pos.x, dy: ev.clientY - t.pos.y } : { ring: r && +r.dataset.i, foe: !!f, sx: ev.clientX, sy: ev.clientY, a: { ...A() }, f: { ...F() } }; api.call('hold', 'tags', true); try { ev.target.setPointerCapture(ev.pointerId); } catch { /* zdarzenie testowe */ } });
addEventListener('pointermove', ev => { if (!drag) return; const d = drag, mx = ev.clientX - d.sx, my = ev.clientY - d.sy; if (d.e) { d.moved = true; d.x = ev.clientX - d.dx; d.y = ev.clientY - d.dy; d.e.style.transform = `translate(${d.x - d.e.offsetWidth / 2}px,${d.y - d.e.offsetHeight}px) scale(${S.scale})`; return; }
  if (d.foe) S.foes = { x: d.f.x + mx, y: d.f.y + my }; else if (d.ring === 0) S.anchor = { ...d.a, x: d.a.x + mx, y: d.a.y + my }; else { const n = { ...d.a, dx: d.a.dx + mx, dy: d.a.dy + my }; if (Math.abs(n.dy) < 5) n.dy = 0; if (Math.abs(n.dx) < 5) n.dx = 0; if (Math.hypot(n.dx, n.dy) >= 50) S.anchor = n; } render(); });
addEventListener('pointerup', () => { if (!drag) return; const d = drag; drag = null; api.call('hold', 'tags', false); if (!d.e) return void api.call('set', d.foe ? { foes: F() } : { anchor: A() }); if (!d.moved) return; let i = near(d.x, d.y + rad() + 5); if (i < 0) i = near(d.x, d.y); const n = d.e.dataset.n; i >= 0 ? assign(n, i) : api.call('pin', n, { x: d.x, y: d.y }); });
addEventListener('dblclick', ev => { const t = open.tags && ev.target.closest('.tag'); if (t && pins[t.dataset.n]) api.call('pin', t.dataset.n, null); });
