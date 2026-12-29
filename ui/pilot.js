// Nakładka ze sprawdzonym pilotem. Teksty z sieci trafiają do DOM przez textContent.
const $ = i => document.getElementById(i); let open = false, p = null, msg = '', zs = '', sig = '', size = 0, asked = 0;
const zones = () => { const z = open ? [[0, 0, innerWidth, innerHeight]] : [...document.querySelectorAll('button,input,#sh')].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height).map(r => [r.x, r.y, r.width, r.height]), k = JSON.stringify(z); if (k !== zs) { zs = k; api.call('zones', 'pilot', z); } }; setInterval(zones, 1000);
function fit() { const h = Math.ceil($('b').getBoundingClientRect().height); if (h !== size) { size = h; api.call('cardSize', h, 'pilot'); } zones(); } addEventListener('resize', () => { size = 0; fit(); });
addEventListener('pointerdown', e => { if (!open || e.button || e.target.closest('button,input')) return; e.target.setPointerCapture(e.pointerId); api.call('hudDrag', true, e.target.id === 'grip', 'pilot'); }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => open && api.call('hudDrag', false));
$('lock').onclick = () => api.call('lock', 'pilot', !open); $('x').onclick = () => api.call('pilot', { open: false }); $('ps').onclick = () => api.call('pilot', { paste: true }); $('zk').onclick = () => p && p.id && api.call('pilot', { link: true });
$('q').onpaste = e => { const t = e.clipboardData.getData('text').trim(); if (!t) return; e.preventDefault(); $('q').value = ''; $('q').blur(); api.call('winBlur', 'pilot'); api.call('pilot', { name: t }); }; $('fm').onsubmit = e => { e.preventDefault(); const v = $('q').value.trim(); if (!v) return; $('q').value = ''; $('q').blur(); api.call('winBlur', 'pilot'); api.call('pilot', { name: v }); }; $('q').onkeydown = e => { if (e.key === 'Escape') { $('q').value = ''; $('q').blur(); api.call('winBlur', 'pilot'); } };
const state = s => { open = s.unlocked.pilot; document.body.classList.toggle('open', open); $('b').classList.toggle('brk', open); document.documentElement.style.setProperty('--op', Math.max(.85, s.settings.opacity)); fit(); }; api.on('state', state); api.call('init').then(state);
const ln = (a, b, c) => { const e = box('ln' + (c ? ' ' + c : '')), x = mk('span'); x.append(a); e.append(x); if (b) e.append(mk('span', b)); return e; }, pc = n => Math.round(n * 100) + '%', hh = h => String(h).padStart(2, '0');
const ago = t => since(t).replace(' min ago', 'm').replace(' h ago', 'h').replace(' days ago', 'd').replace('just now', 'now'), age = t => { const d = (Date.now() - t) / 864e5; return d < 60 ? Math.max(1, Math.round(d)) + ' days' : d < 730 ? Math.round(d / 30.4) + ' months' : (d / 365.25).toFixed(1) + ' years'; };
const km = (t, id) => { const b = mk('button', t, 'lk'); b.title = 'Open on zKillboard'; b.onclick = () => api.call('openKill', id); return b; };
function draw() {
  if (held(draw)) return;
  const k = JSON.stringify([p, msg, Math.floor(Date.now() / 30000)]); if (k === sig) return; sig = k; $('zk').hidden = !(p && p.id); $('po').replaceChildren(...(p && p.id ? [pic('char', p.id, 36, p.name)] : []));
  $('nm').textContent = p ? p.name : 'Pilot check'; $('co').textContent = !p ? msg || 'Copy a name and click paste' : p.corpName ? p.corpName + (p.allianceName ? ' · ' + p.allianceName : '') : p.busy ? 'Checking...' : ''; $('co').title = $('co').textContent; const f = p && p.fight, own = p && p.ties.some(t => t.k === 'own'); $('lv').replaceChildren(...(f && !own ? [risk(f.level)] : []));
  $('ty').replaceChildren(...(p ? p.ties.map(t => ln(t.text, t.t ? ago(t.t) : '', 'ty ' + t.k)) : [])); const n = [];
  if (p) {
    if (f) n.push(ln(f.kind, f.total.danger !== null && f.total.kills ? `danger ${f.total.danger}%` : '', 'kd ' + f.level));
    if (p.born) { const young = Date.now() - p.born < 90 * 864e5, a = document.createDocumentFragment(); a.append(mk('span', age(p.born) + ' old', young ? 'y' : ''), p.joined ? `, in ${p.npc ? 'NPC corp' : 'corp'} ${age(p.joined)}` : ''); n.push(ln(a, p.sec === null ? '' : 'sec ' + p.sec.toFixed(1))); }
    if (f) {
      const m = [f.cyno && mark('risk', 'cyno', 'r', `Cyno fitted on ${f.cyno.n} loss${f.cyno.n > 1 ? 'es' : ''}, last ${since(f.cyno.t)} (${f.cyno.ship})`), f.dictor && mark('bubble', 'dictor ' + f.dictor, 'y', 'Interdictors and heavy interdictors'), f.capital && mark('capital', 'capital ' + f.capital, 'r', 'Capital ships'), (f.covert >= 2 || f.cloak) && mark('cloak', 'cloaky', 'y', `${f.covert} fights in cloaky ships, cloak fitted on ${f.cloak} losses`), f.bombs && mark('pvp', 'smartbombs', 'y'), f.logi >= 2 && mark('star', 'logi ' + f.logi, 'c'), f.soft && mark('hauler', f.soft + ' lost', 'c', 'Haulers and miners lost in a year')].filter(Boolean); if (m.length) n.push(Object.assign(box('', ...m), { id: 'mk' }));
      if (f.ships.length) n.push(Object.assign(box('', ...f.ships.map(s => tip(box('s1', pic('type', s.type, 34), mk('em', '×' + s.n)), `${s.name}, ${s.n} fights`))), { id: 'sh' }));
      n.push(ln(`30 days: ${f.k30}${f.more ? '+' : ''} kills, ${f.l30} lost`, `all ${f.total.kills} / ${f.total.losses}`));
      if (f.gang) n.push(ln(f.gang === 1 ? 'Usually alone' : `Usually ${f.gang} in gang`, `solo ${pc(f.solo)}, max ${f.max}`));
      if (f.rhythm.peak) n.push(ln(`${f.rhythm.zone} ${hh(f.rhythm.peak[0])}-${hh(f.rhythm.peak[1])} EVE`, f.rhythm.now === 'high' ? 'active now' : f.rhythm.now === 'low' ? 'usually asleep' : ''));
      if (f.kill) n.push(ln(km(`Killed ${f.kill.shipName}${f.kill.mineName ? ' in ' + f.kill.mineName : ''}, ${f.kill.sysName}`, f.kill.id), `${f.kill.men > 1 ? f.kill.men + ' pilots, ' : 'solo, '}${ago(f.kill.t)}`)); if (f.loss) n.push(ln(km(`Lost ${f.loss.shipName}, ${f.loss.sysName}`, f.loss.id), `${fmt(f.loss.val)}, ${ago(f.loss.t)}`, 'ls'));
      if (f.places.length) n.push(ln('Mostly ' + f.places.map(x => `${x.name} ×${x.n}`).join(', '), f.wspace >= .1 ? `w-space ${pc(f.wspace)}` : '', 'dim'));
      if (!f.kill && !f.loss) n.push(ln('No fights on record', '', 'dim'));
    }
    if (p.error) n.push(ln(p.error, '', 'dim')); else if (p.busy && p.id) n.push(ln('Reading zKillboard...', '', 'dim'));
  }
  $('bd').replaceChildren(...n); fit();
}
const got = s => { p = s.pilot; msg = s.msg; draw(); if (s.ask && s.ask !== asked) { asked = s.ask; $('q').focus(); } }; api.on('pilot', got); api.call('pilot').then(got); setInterval(draw, 5000);
