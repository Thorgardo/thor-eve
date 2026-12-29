// Schemat chaina nad grą. Zablokowany przepuszcza kliknięcia, łapie je tylko na systemach i przyciskach.
const $ = i => document.getElementById(i); let open = false, s = null, pick = 0, zs = '', size = 0, sig = '';
const zones = () => { const z = open ? [[0, 0, innerWidth, innerHeight]] : [...document.querySelectorAll('#lock,#m .bg,#d button')].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height).map(r => [r.x, r.y, r.width, r.height]), k = JSON.stringify(z); if (k !== zs) { zs = k; api.call('zones', 'chain', z); } }; setInterval(zones, 1000);
function fit() { const h = Math.ceil($('b').getBoundingClientRect().height); if (h !== size) { size = h; api.call('cardSize', h, 'chain'); } zones(); } addEventListener('resize', () => { size = 0; fit(); });
addEventListener('pointerdown', e => { if (!open || e.button || e.target.closest('button,.n')) return; e.target.setPointerCapture(e.pointerId); api.call('hudDrag', true, e.target.id === 'grip', 'chain'); }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => open && api.call('hudDrag', false));
const state = x => { open = x.unlocked.chain; document.body.classList.toggle('open', open); $('b').classList.toggle('brk', open); document.documentElement.style.setProperty('--op', x.settings.opacity); fit(); }; api.on('state', state); api.call('init').then(state);
$('lock').onclick = () => api.call('lock', 'chain', !open); $('x').onclick = () => api.call('chainMap', { open: false });
function pickSys(id) { pick = id === pick ? 0 : id; draw(); } // drugi klik zwija opis
const line = (a, b, c) => { const e = box('l' + (c ? ' ' + c : ''), mk('span', a)); if (b) e.append(mk('span', b)); return e; };
function draw() {
  if (!s) return; const k = JSON.stringify([s, pick, Math.floor(Date.now() / 30000)]); if (k === sig) return; sig = k; const live = new Set(s.fights), n = s.chain.length, r = s.chain.find(x => x.id === pick), m = s.map;
  $('cn').textContent = n > 1 ? `${n} systems${m.error ? ', map not updating' : ''}` : !m.set ? 'connect your map in Settings' : m.error || (!m.ok ? 'loading the map...' : !s.home ? 'set your home in the Chain tab' : 'nothing connected to home'); drawMap($('m'), s, live);
  // Skala z szerokości okna: szersze okno to większy schemat
  const g = $('m').querySelector('.mw svg'); if (g) { const w = g.viewBox.baseVal.width, h = g.viewBox.baseVal.height; g.style.width = `min(100%,${Math.round(w * Math.min(1.8, 540 / h))}px)`; g.style.height = 'auto'; }
  $('d').className = r ? 'rk-' + r.level : ''; $('d').replaceChildren(...(r ? [(() => { const h = mk('span'), b = mk('b', r.name), o = tip(mk('button', 'card', 'pb'), 'Open the full card in THOR'); if (r.custom) b.append(mk('small', r.custom)); h.append(cls(r.cls), b); o.onclick = () => api.call('chainMap', { show: r.id }); return box('l', h, risk(r.level), o); })(),
    ...(r.skip ? [] : [line(r.resident ? r.resident.name + (r.resident.more ? ` +${r.resident.more}` : '') : r.level === 'loading' ? 'Loading kill history...' : 'nobody known', [r.zone, r.active === 'high' && 'active now'].filter(Boolean).join(', ')), line(r.why[0] || '', r.last ? 'kill ' + since(r.last) : r.level === 'loading' ? '' : 'no kills')]), r.via ? line('Way in: ' + holeText(r.via) + (r.via.size ? `, size ${r.via.size}` : ''), r.here.map(c => c.name).join(', ')) : null].filter(Boolean) : [])); fit();
}
const got = x => { if (x) { s = x; draw(); } }; api.on('chain', got); api.call('chainMap').then(got); setInterval(draw, 5000);
