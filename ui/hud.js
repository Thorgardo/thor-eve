const $ = i => document.getElementById(i), ch = new Butterfly($('c'), { mini: true });
const chip = (c, t) => { const s = document.createElement('span'); s.style.setProperty('--c', c); s.textContent = t; s.className = 'st'; return s; };
let open = false; const zones = () => { const r = $('lock').getBoundingClientRect(); api.call('zones', 'hud', open ? [[0, 0, innerWidth, innerHeight]] : [[r.x, r.y, r.width, r.height]]); };
addEventListener('resize', zones); $('x').onclick = () => api.call('win', 'hud', false); $('lock').onclick = () => api.call('lock', 'hud', !open);
addEventListener('pointerdown', e => { if (!open || e.target.closest('.lock')) return; e.target.setPointerCapture(e.pointerId); api.call('hudDrag', true, e.target.id === 'grip'); }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => open && api.call('hudDrag', false));
const state = s => { open = s.unlocked.hud; document.body.classList.toggle('open', open); $('b').classList.toggle('brk', open); zones(); document.documentElement.style.setProperty('--op', s.settings.opacity); };
api.on('state', state); api.call('init').then(state);
api.on('tick', s => {
  if (!s) return; $('nm').textContent = (s.replay ? 'Preview: ' : '') + s.name + (s.system ? ', ' + s.system : ''); $('wd').textContent = `${s.window} s avg`;
  $('o').textContent = fmt(s.rates.out); $('i').textContent = fmt(s.rates.in); $('r').textContent = fmt(s.rates.rep); $('ro').textContent = fmt(s.rates.repOut);
  const span = 90, cut = s.series.out.length - span - s.window; ch.set({ out: s.series.out.slice(cut), in: s.series.in.slice(cut), rep: s.series.rep.slice(cut) }, s.window, s.t0, s.window);
  const c = []; if (s.status.tackle) c.push(chip('var(--in)', `${s.status.tackle.kind === 'scramble' ? 'Scram' : 'Point'} ${s.status.tackle.who}`)); if (s.status.jam) c.push(chip('var(--warn)', 'Jam ' + s.status.jam.who)); if (s.status.neut) c.push(chip('var(--cap)', 'Neut ' + s.status.neut.who)); $('st').replaceChildren(...c);
  $('rl').replaceChildren(...s.reloads.slice(0, 2).map(r => { const d = document.createElement('div'); d.className = 'rl'; d.style.setProperty('--p', (100 - r.left / r.total * 100) + '%'); d.append(document.createElement('i')); const e = document.createElement('em'); e.textContent = `Reloading ${Math.ceil(r.left)} s: ${r.charge}`; d.append(e); return d; }));
  $('hint').textContent = s.hint;
});
