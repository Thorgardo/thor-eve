const $ = i => document.getElementById(i); let g = null, pick = null, sel = 0, list = [], sig = '';
const SEC = s => s === null ? '#87939a' : s >= 1 ? '#2c75e1' : s >= .9 ? '#399aeb' : s >= .8 ? '#4ecef8' : s >= .7 ? '#60dba3' : s >= .6 ? '#71e754' : s >= .5 ? '#f3fd82' : s >= .4 ? '#dc6d07' : s >= .3 ? '#ce440f' : s >= .2 ? '#bc1113' : s > 0 ? '#731f20' : '#8d3264';
const sn = s => { const e = mk('span', s.name + ' '), i = mk('b', s.sec === null ? '' : s.sec.toFixed(1)); i.style.color = SEC(s.sec); e.append(i); return e; };
$('ti').append(ico('pvp'), 'Gates');
// Zablokowane okno łapie mysz tylko nad polami, przyciskami i trasą, odblokowane w całości. Obszary wysyłaj po każdej zmianie, a co sekundę dla pewności
let open = false, zs = ''; const zones = () => { const z = open ? [[0, 0, innerWidth, innerHeight]] : [...document.querySelectorAll('button,input,#rt')].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height).map(r => [r.x, r.y, r.width, r.height]), k = JSON.stringify(z); if (k !== zs) { zs = k; api.call('zones', 'gate', z); } }; setInterval(zones, 1000);
addEventListener('pointerdown', e => { if (!open || e.button || e.target.closest('button,input')) return; e.target.setPointerCapture(e.pointerId); api.call('hudDrag', true, e.target.id === 'grip', 'gate'); }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => open && api.call('hudDrag', false));
$('lock').onclick = () => api.call('lock', 'gate', !open); $('x').onclick = () => api.call('gate', { open: false });
const state = s => { open = s.unlocked.gate; document.body.classList.toggle('open', open); $('b').classList.toggle('brk', open); document.documentElement.style.setProperty('--op', Math.max(.8, s.settings.opacity)); fit(); }; api.on('state', state); api.call('init').then(state);
// Okno otwiera się bez zabierania klawiatury, bierze ją kliknięte pole i oddaje zaraz po wyborze
const done = () => { pick = null; list = []; $('sg').replaceChildren(); document.activeElement.blur(); api.call('winBlur', 'gate'); sig = ''; draw(); };
function typing(i, choose) {
  i.onfocus = () => { pick = i; ask(i, choose, true); setTimeout(() => i.select()); }; i.oninput = () => { pick = i; ask(i, choose); };
  i.onkeydown = e => { if (e.key === 'Escape') done(); else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (list.length) { sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length; [...$('sg').children].forEach((b, k) => b.classList.toggle('on', k === sel)); } } else if (e.key === 'Enter' && list[sel]) { choose(list[sel].id); done(); } };
}
async function ask(i, choose, first) { const q = first ? '' : i.value, l = await api.call('suggest', q); if (pick !== i || (!first && q !== i.value)) return; list = l; sel = 0; $('sg').replaceChildren(...l.map((s, k) => { const b = mk('button', null, k ? '' : 'on'); b.append(sn(s)); b.onpointerdown = e => e.preventDefault(); b.onclick = () => { choose(s.id); done(); }; return b; })); if (!l.length && q.trim().length >= 3) $('sg').append(mk('span', 'No system starts with that', 'dim')); fit(); }
addEventListener('blur', () => { if (pick) done(); });
const av = mk('input'); av.id = 'av'; av.placeholder = 'avoid...'; av.setAttribute('aria-label', 'System to avoid'); av.autocomplete = 'off'; av.spellcheck = false; typing($('to'), id => api.call('gate', { dest: id })); typing(av, id => { av.value = ''; api.call('gate', { avoid: id }); });
const key = (t, c, title, fn) => { const b = tip(mk('button', t, c), title); b.onclick = fn; return b; };
function draw() {
  if (held(draw)) return;
  if (!g || pick) return; const s = JSON.stringify([g, Math.floor(Date.now() / 20000)]); if (s === sig) return; sig = s;
  $('fr').replaceChildren(g.from ? (g.from.wh ? mk('span', g.from.name) : sn(g.from)) : mk('span', 'no scout', 'dim')); $('to').value = g.dest ? g.dest.name : ''; const r = g[g.mode] || g.short;
  const st = $('st'); st.className = ''; st.textContent = !g.dest ? 'Set a destination' : g.from && g.from.wh ? 'In a wormhole' : g.error ? g.error : !r ? 'Checking...' : r.jumps === 0 ? 'Arrived' : ''; if (g.error) st.className = 'bad y';
  const label = (m, t) => { const x = g[m], b = key(`${t} ${x ? x.jumps + ' j' : g.busy ? '...' : ''}`, 'kb' + (g.mode === m ? ' on' : ''), m === 'short' ? 'Fewest jumps' : 'High-sec first, and around systems with a camp on the way', () => api.call('gate', { mode: m })); if (x && x.camps) b.append(mk('span', ` ${x.camps} camp${x.camps > 1 ? 's' : ''}`, 'r')); return b; };
  const ok = r && r.jumps > 0 && !g.error, sum = !ok ? null : !g.feed ? mk('span', 'Live kills are off, cannot check', 'y') : r.camps ? mk('span', g.mode === 'safe' ? 'No way around' : '', 'r') : mk('span', r.list.length ? 'Recent gate kills' : 'No gate kills', r.list.length ? 'y' : 'g');
  if (sum && g.feed) sum.append(mk('span', g.covers < 55 ? ` (last ${g.covers} min)` : ' in 1 h', 'dim')); if (sum) tip(sum, 'Only kills show a camp. One that has not caught anybody yet stays invisible.');
  const gc = key('Gatecheck', 'kb', 'Open this route on eve-gatecheck.space', () => api.call('gate', { link: true })); gc.style.marginLeft = 'auto'; $('md').replaceChildren(...(ok ? [label('short', 'Shortest'), label('safe', 'Safest'), sum, gc] : [])); $('md').style.display = ok ? '' : 'none';
  $('rt').replaceChildren(...(ok ? r.ids.map(x => { const i = tip(mk('i', null, x.hot ? 'h' + x.hot : ''), `${x.name} ${x.sec === null ? '' : x.sec.toFixed(1)}`); i.style.setProperty('--s', SEC(x.sec)); return i; }) : []));
  $('cl').replaceChildren(...(ok ? r.list.slice(0, 5).map(c => { const a = mk('span'), d = box('cp' + (c.camp ? ' camp' : ''), a, mk('em', short(c.last))); a.append(mk('b', c.camp ? 'Camp ' : 'Kill '), `${c.name} › ${c.gate} gate, ${c.n} kill${c.n > 1 ? 's' : ''}`, ...[c.bomb && 'smartbombs', c.bubble && 'bubbles', c.who && 'by ' + c.who].filter(Boolean).map(t => ', ' + t)); if (g.dest.id !== c.sys && g.from.id !== c.sys) d.append(key('avoid', 'ch', 'Add to the avoid list', () => api.call('gate', { avoid: c.sys }))); d.title = `In ${c.name}, at the gate to ${c.gate}. Up to ${c.gang} attackers${c.who ? ', ' + c.who : ''}.`; return d; }) : []), ...(ok && r.through.length ? [mk('div', 'Cannot avoid: ' + r.through.join(', '), 'y')] : []), ...(ok && g.mode === 'safe' && r.around.length ? [mk('div', 'Goes around: ' + r.around.join(', '), 'g')] : []));
  $('al').replaceChildren(av, ...g.avoid.map(a => key(a.name + ' ×', 'ch', 'Stop avoiding ' + a.name, () => api.call('gate', { avoid: a.id }))));
  fit();
}
const short = t => since(t).replace(' min ago', 'm').replace(' h ago', 'h').replace('just now', 'now');
let size = 0; function fit() { const h = Math.ceil($('b').getBoundingClientRect().height); if (h !== size) { size = h; api.call('cardSize', h, 'gate'); } zones(); } addEventListener('resize', () => { size = 0; fit(); });
api.on('gate', x => { g = x; draw(); }); api.call('gate').then(x => { g = x; draw(); }); setInterval(draw, 5000);
