// Mały schemat chaina: domek po lewej, każdy skok w prawo. Linie jak w Wandererze: środek pokazuje masę, obwódka czas do zamknięcia, a litera rozmiar.
const tagOf = r => (r.tag || ((r.custom || '').length <= 3 ? r.custom : '') || '').slice(0, 6);
function mapLayout(rows, width) {
  const kids = new Map(), at = new Map(), top = rows.some(tagOf) ? 7 : 0, H = 32 + top, deep = Math.max(1, ...rows.map(r => r.depth)), step = Math.max(56, Math.min(66, Math.floor((width - 62) / deep))); let leaf = 0;
  for (const r of rows) if (r.from !== null) { if (!kids.has(r.from)) kids.set(r.from, []); kids.get(r.from).push(r); }
  const put = r => { const k = kids.get(r.id) || []; k.forEach(put); at.set(r.id, { x: 34 + r.depth * step, y: k.length ? (at.get(k[0].id).y + at.get(k[k.length - 1].id).y) / 2 : 13 + top + leaf++ * H }); };
  for (const r of rows) if (r.from === null) put(r);
  return { at, step, w: 34 + deep * step + 28, h: leaf * H };
}
if (typeof module !== 'undefined') module.exports = { mapLayout };
const svg = (t, a, ...n) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) e.setAttribute(k, a[k]); e.append(...n.filter(Boolean)); return e; };
const holeKind = v => 'e' + (v.gate ? ' gate' : '') + (v.mass === 2 ? ' crit' : v.mass === 1 ? ' half' : ''), FITS = { S: 'up to destroyers', M: 'up to battlecruisers', L: 'up to battleships', XL: 'freighters and capitals' };
function drawMap(el, s, live) {
  el.hidden = s.chain.length < 2; if (el.hidden) return el.replaceChildren();
  const rows = s.chain, { at, step, w, h } = mapLayout(rows, 256), by = new Map(rows.map(r => [r.id, r])), fit = Math.floor(step / 5.6), B = [], E = [], N = [], title = t => svg('title', {}, t);
  const edge = (a, b, v, d, x, y, c = '') => { E.push(v.time && svg('path', { d, class: 't t' + v.time }), svg('path', { d, class: holeKind(v) + c }), svg('path', { d, class: 'hit' }, title(`${by.get(a).name} to ${by.get(b).name}: ${holeText(v)}${v.size ? `, size ${v.size}, ${FITS[v.size]}` : ''}`)));
    if (v.size) { const w = v.size.length > 1 ? 13 : 9; E.push(svg('g', { class: 'z', transform: `translate(${x} ${y})` }, svg('rect', { x: -w / 2, y: -5.5, width: w, height: 11 }), svg('text', { y: 3 }, v.size))); } };
  for (const l of s.loops) { const a = at.get(l.a), b = at.get(l.b), m = Math.max(a.x, b.x) + step / 2 - 4; edge(l.a, l.b, l.via, a.x === b.x ? `M${a.x + 13} ${a.y}C${m} ${a.y} ${m} ${b.y} ${b.x + 13} ${b.y}` : `M${a.x} ${a.y}L${b.x} ${b.y}`, a.x === b.x ? (a.x + 13 + 3 * m) / 4 : (a.x + b.x) / 2, (a.y + b.y) / 2, ' loop'); }
  for (const r of rows) if (r.from !== null) { const a = at.get(r.from), b = at.get(r.id), m = b.x - step / 2; edge(r.from, r.id, r.via, `M${a.x + 13} ${a.y}C${m + 4} ${a.y} ${m - 4} ${b.y} ${b.x - 13} ${b.y}`, m, (a.y + b.y) / 2); }
  for (const r of rows) {
    const { x, y } = at.get(r.id), n = r.name.length > fit ? r.name.slice(0, fit - 1) + '…' : r.name, rest = r.here.filter(c => !c.me), me = rest.length < r.here.length, tag = tagOf(r), tw = 5 + tag.length * 5.4;
    const g = svg('g', { class: `n k-${clsKey(r.cls)} rk-${r.level}${r.id === pick ? ' on' : ''}${live.has(r.id) ? ' live' : ''}${me ? ' me' : ''}`, transform: `translate(${x} ${y})`, 'data-id': r.id }, title([r.name + (r.tag ? ` [${r.tag}]` : '') + (r.custom ? `, ${r.custom}` : ''), r.via && holeText(r.via), r.here.length && 'Here: ' + r.here.map(c => c.name).join(', '), live.has(r.id) && 'Fight now', ...r.why].filter(Boolean).join('\n')),
      svg('rect', { class: 'bx', x: -13, y: -8, width: 26, height: 14 }), svg('rect', { class: 'rk', x: -13, y: 6, width: 26, height: 2 }), svg('text', { y: 3, class: 'c' }, clsShort(r.cls)), svg('text', { y: 19, class: 'l' }, n),
      r.from === null && svg('path', { class: 'hm', d: 'M-29 0L-23 -6L-17 0M-27 -1V5H-19V-1' }), me && svg('rect', { class: 'you', x: -15.5, y: -10.5, width: 31, height: 20.5 }), rest.length && svg('circle', { class: 'who' + (rest.some(c => c.mine) ? ' mine' : ''), cx: 14, cy: -8, r: 3.5 }),
      tag && svg('g', { class: 'tg', transform: `translate(${-15 + tw / 2} -12)` }, svg('rect', { x: -tw / 2, y: -5.5, width: tw, height: 11 }), svg('text', { y: 3.2 }, tag)));
    const bg = svg('rect', { class: 'bg' + (r.id === pick ? ' on' : ''), x: x - step / 2 + 1, y: y - 12, width: step - 2, height: 33, 'data-id': r.id }); g.onclick = bg.onclick = () => pickSys(r.id); N.push(g); B.push(bg); // tło pod liniami, żeby ich nie zasłaniało
  }
  const all = [...rows.map(r => r.via).filter(Boolean), ...s.loops.map(l => l.via)], key = [[all.some(v => v.mass === 1), 'half', 'half mass'], [all.some(v => v.mass === 2), 'crit', 'critical'], [all.some(v => v.time === 1), 't1', 'EOL'], [all.some(v => v.time === 2), 't2', 'deep EOL'], [s.loops.length, 'loop', 'extra link']].filter(x => x[0]);
  const who = rows.some(r => r.here.some(c => !c.me)), me = rows.some(r => r.here.some(c => c.me)); el.replaceChildren(box('mw', svg('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': `Map of the chain, ${rows.length} systems` }, ...B, ...E.filter(Boolean), ...N)), key.length || who || me ? box('mk', me ? box('', svg('svg', { width: 14, height: 10 }, svg('rect', { class: 'you', x: 1, y: 1, width: 12, height: 8 })), mk('span', 'you')) : null, ...key.map(([, c, t]) => box('', svg('svg', { width: 16, height: 6 }, svg('path', { d: 'M0 3H16', class: c[0] === 't' ? 't ' + c : 'e ' + c }), c[0] === 't' && svg('path', { d: 'M0 3H16', class: 'e' })), mk('span', t))), who ? box('', svg('svg', { width: 7, height: 7 }, svg('circle', { class: 'who', cx: 3.5, cy: 3.5, r: 3 })), mk('span', 'pilot')) : null) : '');
}
// Najechanie na schemat podświetla wiersz listy i odwrotnie
if (typeof document !== 'undefined') for (const t of ['mouseover', 'mouseout']) document.addEventListener(t, e => { const id = (e.target.closest('[data-id]') || { dataset: {} }).dataset.id, on = t === 'mouseover'; for (const x of document.querySelectorAll('.hv')) x.classList.remove('hv'); if (on && id) for (const x of document.querySelectorAll(`[data-id="${+id}"]:not(input)`)) x.classList.add('hv'); });
