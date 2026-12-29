const $ = i => document.getElementById(i); let open = false, alarm = null, last = null;
const zones = () => { const r = $('lock').getBoundingClientRect(); api.call('zones', 'scout', open ? [[0, 0, innerWidth, innerHeight]] : [r, ...['paste', 'sig', 'rep', 'rol', 'pil'].map(i => $(i).getBoundingClientRect()), ...($('fg').childElementCount ? [$('fg').getBoundingClientRect()] : [])].map(r => [r.x, r.y, r.width, r.height])); };
addEventListener('resize', zones); 
// Nick pilota: Ctrl+V sprawdza od razu, wpisany czeka na Enter, puste pole i przycisk bierze nick ze schowka. Potem klawiatura wraca do gry.
const give = () => { $('pq').blur(); api.call('winBlur', 'scout'); }, ask = v => { $('pq').value = ''; api.call('pilot', v ? { name: v } : { paste: true }); give(); };
$('rol').onclick = () => api.call('roll', { open: true }); $('pil').onsubmit = e => { e.preventDefault(); ask($('pq').value.trim()); }; $('pq').onpaste = e => { const t = e.clipboardData.getData('text').trim(); if (!t) return; e.preventDefault(); ask(t); }; $('pq').onkeydown = e => { if (e.key === 'Escape') { $('pq').value = ''; give(); } };
addEventListener('click', e => { if (e.target.id !== 'pq' && !e.target.closest('#pil')) give(); });
 $('x').onclick = () => api.call('win', 'scout', false); $('lock').onclick = () => api.call('lock', 'scout', !open);
// Jedno kliknięcie: skan ze schowka na dscan.info, link z powrotem do schowka
let said = null; const say = (text, cls, ms = 8000) => { said = { text, cls, till: Date.now() + ms }; draw(); };
$('paste').onclick = async () => { const b = $('paste'); if (b.disabled) return; b.disabled = true; say('Uploading to dscan.info...', '', 30000); try { await api.call('pasteScan'); say('Link ready, paste it in chat', 'ok'); } catch (e) { say(e.message.replace(/^.*Error: /, ''), 'bad'); } b.disabled = false; };
const btn = (id, wait, fn) => { $(id).onclick = async () => { const b = $(id); if (b.disabled) return; b.disabled = true; if (wait) say(wait, '', 30000); try { say(await fn(), 'ok'); } catch (e) { say(e.message.replace(/^.*Error: /, ''), 'bad'); } b.disabled = false; }; };
btn('sig', 'Comparing...', async () => { const t = await api.call('pasteSigs'), n = last && last.over ? last.over.name + ': ' : ''; return n && t.startsWith(n) ? t.slice(n.length) : t; }); btn('rep', '', async () => { await api.call('report', last && last.over ? last.over.id : 0); return 'Report copied, paste it in chat'; });
addEventListener('pointerdown', e => { if (!open || e.target.closest('.lock,button,input,#fg')) return; e.target.setPointerCapture(e.pointerId); api.call('hudDrag', true, e.target.id === 'grip', 'scout'); }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => open && api.call('hudDrag', false));
const state = s => { open = s.unlocked.scout; document.body.classList.toggle('open', open); $('b').classList.toggle('brk', open); zones(); document.documentElement.style.setProperty('--op', s.settings.opacity); };
api.on('state', state); api.call('init').then(state);
const line = (t, s, c) => { const e = mk('div', null, 'l' + (c ? ' ' + c : '')), a = mk('span'); a.append(t); e.append(a); if (s) e.append(mk('span', s)); return e; };
const short = t => since(t).replace(' min ago', 'm').replace(' h ago', 'h').replace(' days ago', 'd').replace('just now', 'now');
// Ping o walce w chainie: gdzie, kto kontra kto i ilu, czym. Kliknięty zwija się do jednej linijki i otwiera szczegóły.
const acked = new Set(); let fgSig = '';
function drawFights() {
  const l = ((last && last.fights) || []).filter(f => f.live && f.pinged), sig = JSON.stringify([l, [...acked], Math.floor(Date.now() / 10000)]); if (sig === fgSig) return; fgSig = sig;
  $('fg').replaceChildren(...l.slice(0, 3).map((f, i) => {
    const k = f.key + f.rank, e = mk('div', null, `f ${f.size}` + (Date.now() - f.pinged < 6000 && !acked.has(k) ? ' new' : '')), h = line(document.createDocumentFragment(), short(f.last)), s = h.firstChild; s.append(mk('b', f.label), ' ' + f.name + ' ', cls(f.cls), ` ${f.jumps ? f.jumps + ' j from home' : 'HOME'}${f.custom ? ', ' + f.custom : ''}`); e.append(h);
    if (!i && !acked.has(k)) { const v = document.createDocumentFragment(); f.sides.forEach((x, j) => { if (j) v.append(' v '); v.append(mk('bdi', `${x.name} ${x.n}`, x.own ? 'own' : '')); }); e.append(line(v, fmt(f.isk) + ' ISK lost')); e.append(line(f.sides.map(x => x.ships.slice(0, 2).map(y => (y.n > 1 ? y.n + '× ' : '') + y.name).join(', ')).filter(Boolean).join(' v '), `${f.n} kill${f.n > 1 ? 's' : ''}`, 'd')); }
    e.title = 'Pilots seen on killmails. Click for details'; e.onclick = () => { acked.add(k); api.call('openFight', f.key); draw(); }; return e; }));
}
// Najwyżej osiem wąskich linijek. Pełne dane są w zakładce Scout.
function draw() {
  if (held(draw)) return;
  drawFights(); const c = last && last.over; if (last) $('wn').replaceChildren(...last.cut.slice(0, 2).map(w => line(w.short, last.chars.filter(x => x.mine).length > 1 ? w.who.split(' ')[0] : '', 'wr' + (w.level < 2 ? ' y1' : ''))), ...last.sightings.slice(0, 2).map(w => line(`${w.foe ? 'Enemy' : 'Target'} ${w.name} ${w.how === 'active' ? 'active in' : 'lives in'} ${w.sysName}`, `${w.jumps} j`, 'wt' + (w.foe ? ' foe' : '')))); if (!c && last && ($('fg').childElementCount || $('wn').childElementCount)) { $('nm').textContent = 'Chain watch'; $('cl').replaceChildren(); $('rk').replaceChildren(); $('bd').replaceChildren(); } $('al').textContent = alarm && Date.now() - alarm.t < 30000 ? alarm.text : '';
  if (c) {
    const n = [], hot = c.hot.slice(0, 3), live = last.feed.on, foes = c.residents.filter(r => !r.left), r = foes[0] || c.residents[0];
    $('nm').replaceChildren(c.name, ...(c.tag ? [tagPill(c.tag)] : [])); $('cl').replaceChildren(cls(c.cls), ...(c.effect ? [' ', effect(c.effect)] : []), ...(c.statics.length ? [mk('span', ' › '), ...c.statics.flatMap(s => [s.to ? cls(s.to, `Static ${s.code}`) : s.code, ' '])] : [])); $('rk').replaceChildren(risk(c.verdict.level));
    if (c.pvp.level !== 'loading') { const l = line(`PvP ${pvpText(c.pvp).toLowerCase()}`, c.pvp.why[0], 'pvp ' + c.pvp.level); l.title = c.pvp.why.join('\n'); n.push(l); }
    if (c.whyShown === 'new') n.push(line('New on the map', c.route.length > 1 ? `${c.route.length - 1} jump${c.route.length > 2 ? 's' : ''} from home` : '', 'new'));
    if (r) n.push(line(r.name + (c.residents.length > 1 ? ` +${c.residents.length - 1}` : ''), r.own ? 'your corp' : (r.info && r.info.n ? r.info.n + ' pilots, ' : '') + (r.left ? 'may be gone' : r.level), r.own ? 'own' : '')); else n.push(line(c.busy ? 'Loading kill history...' : c.wspace ? 'No clear residents' : 'Known space', '', 'd'));
    if (c.before) n.push(line(`Been here ${since(c.before.at)}${c.before.what ? ': ' + c.before.what : ''}`, '', 'new'));
    // Wynik sygnatur wisi minutę, potem zostaje w zakładce Scout
    const g = c.sigs; if (g && Date.now() - g.at < 60e3) { const w = x => x.id + (SIG[x.kind] ? ' ' + SIG[x.kind][0].toLowerCase() : ''), add = (t, l, k) => { if (l.length) n.push(line(`${t}: ${l.map(w).join(', ')}`, l.length > 3 ? String(l.length) : '', k)); }; add('New', g.rows.filter(x => x.isNew), 'ok'); add('Gone', g.gone, 'bad'); add('Not on map', g.rows.filter(x => x.noMap), 'new'); }
    if (c.rhythm.peak) n.push(line(`${c.rhythm.zone} ${String(c.rhythm.peak[0]).padStart(2, '0')}-${String(c.rhythm.peak[1]).padStart(2, '0')} EVE`, c.rhythm.now === 'high' ? 'active now' : c.rhythm.now === 'low' ? 'usually asleep' : '', 'd'));
    // Na żywo: kto kogo zabija w tej chwili i czym lata
    const dot = mk('span', null, 'dot' + (live ? ' on' : '')), f = document.createDocumentFragment(); f.append(dot, hot.length ? `${c.hot.length} kill${c.hot.length > 1 ? 's' : ''} in 2 h` : c.last ? `Last kill ${since(c.last)}` : 'No kills on record'); n.push(line(f, `${c.day.n} today, ${c.week.n} in 7 d`));
    for (const k of hot) n.push(line(`${k.ship} by ${k.by || 'NPC'} (${k.pilots})${k.with ? ': ' + k.with : ''}`, short(k.t), 'hot'));
    // Najwyżej jedna linijka na historię: własna notatka ma pierwszeństwo przed evictionem z ostatnich 30 dni
    const ev = c.evictions[0]; if (c.note) n.push(line('Note: ' + c.note, '', 'note')); else if (ev && Date.now() - ev.end < 30 * 864e5) n.push(line(`Evicted: ${ev.lost[0] ? ev.lost[0].corp : '?'} by ${ev.by[0] ? ev.by[0].corp : '?'}`, short(ev.end)));
    if (c.error) n.push(line(c.error, '', 'd')); $('bd').replaceChildren(...n);
    // Obok przycisku: wynik wysyłki, a poza tym ostatni skan
    const m = said && Date.now() < said.till ? said : null, sc = c.scan && Date.now() - c.scan.at < 1800e3 ? c.scan : null; $('ss').textContent = m ? m.text : sc ? 'Scan: ' + scanLine(sc) : 'No d-scan yet'; $('ss').className = m ? m.cls : sc ? '' : 'd'; $('sa').textContent = !m && sc ? short(sc.at) : '';
  }
  const h = Math.ceil($('b').getBoundingClientRect().height); if (h !== size) { size = h; api.call('cardSize', h); }
  const y = $('paste').offsetTop + innerWidth + ($('fg').offsetHeight + $('fg').offsetTop) * 1e4; if (y !== spot) { spot = y; zones(); } // przycisk zjeżdża razem z treścią
}
let size = 0, spot = 0; addEventListener('resize', () => { size = 0; });
api.on('scout', s => { last = s; draw(); }); api.on('scoutAlert', a => { if (/^(fight|cut|watch)/.test(a.kind)) return; alarm = a; draw(); }); api.call('scout').then(s => { last = s; draw(); }); setInterval(draw, 1000);
