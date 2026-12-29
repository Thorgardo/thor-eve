'use strict';
// Składa pojedyncze kille w walki: kto z kim, ilu ludzi, czym latali i jak duże to było
const { isStructure, npcCorp } = require('./intel'), { group, CAPITAL } = require('./dscan');
const MIN = 60e3, GAP = 15 * MIN, POD = 29, RANK = { gank: 1, small: 2, structure: 3, big: 3 };
// Strona to sojusz, a bez sojuszu corp. Piloci z corpów NPC nic o sobie nie mówią, więc każdy jest osobno (ujemne id postaci).
const side = x => x[1] || (npcCorp(x[0]) ? (x[3] ? -x[3] : 0) : x[0]);

function fights(kills, now, { own = new Set(), span = 180 * MIN } = {}) {
  const list = kills.filter(k => !k.npc && now - k.t < span && (k.v[3] || isStructure(k.v[2]))).sort((a, b) => a.t - b.t), out = []; let cur = null;
  for (const k of list) { if (!cur || k.t - cur[cur.length - 1].t > GAP) out.push(cur = []); cur.push(k); }
  return out.map(ks => describe(ks, own)).reverse();
}
function describe(ks, own) {
  const E = new Map(), W = new Map(); const get = x => { const id = side(x); if (!id) return null; let e = E.get(id); if (!e) E.set(id, e = { id, kind: x[1] ? 'alliance' : 'corp', corp: x[0], pilots: new Map(), kills: 0, lost: 0, isk: 0, own: false }); if (own.has(x[0])) e.own = true; if (x[3] && x[2] && group(x[2]) !== POD && !isStructure(x[2])) e.pilots.set(x[3], x[2]); else if (x[3] && !e.pilots.has(x[3])) e.pilots.set(x[3], 0); return e; };
  const link = (a, b, w) => { if (a === b) return; for (const [x, y] of [[a, b], [b, a]]) { if (!W.has(x)) W.set(x, new Map()); W.get(x).set(y, (W.get(x).get(y) || 0) + w); } };
  for (const k of ks) {
    const v = get(k.v), at = [...new Set(k.a.map(get).filter(Boolean))]; if (v) { v.lost++; v.isk += k.val; } for (const a of at) if (a !== v) a.kills++;
    at.forEach((a, i) => { if (v) link(a.id, v.id, -1.5); for (const b of at.slice(i + 1)) link(a.id, b.id, 1); });
  }
  // Dwie strony: zaczyna najbardziej zaangażowany, każdy następny idzie tam, gdzie pomagał, i naprzeciw tych, do których strzelał
  const rest = [...E.values()].sort((a, b) => b.kills + b.lost - a.kills - a.lost || b.pilots.size - a.pilots.size), S = [[], []]; const pull = (e, s) => s.reduce((n, x) => n + ((W.get(e.id) && W.get(e.id).get(x.id)) || 0), 0); if (rest.length) S[0].push(rest.shift());
  while (rest.length) { let best = 0, top = -1, d = 0; rest.forEach((e, i) => { const x = pull(e, S[0]) - pull(e, S[1]); if (Math.abs(x) > top) { top = Math.abs(x); best = i; d = x; } }); const e = rest.splice(best, 1)[0]; S[d > 0 || (d === 0 && e.kills > e.lost) ? 0 : 1].push(e); }
  const sum = (s, k) => s.reduce((n, e) => n + e[k], 0);
  const sides = S.filter(s => s.length).map(s => { const ships = new Map(); for (const e of s) for (const t of e.pilots.values()) if (t) ships.set(t, (ships.get(t) || 0) + 1);
    return { who: s.sort((a, b) => b.pilots.size - a.pilots.size || b.kills - a.kills).map(e => ({ id: e.id, kind: e.kind, corp: e.corp, n: e.pilots.size, own: e.own })), n: s.reduce((n, e) => n + e.pilots.size, 0), lost: sum(s, 'lost'), isk: sum(s, 'isk'), own: s.some(e => e.own), ships: [...ships].map(([type, n]) => ({ type, n, cap: CAPITAL.has(group(type)) })).sort((a, b) => b.cap - a.cap || b.n - a.n) }; }).sort((a, b) => a.isk - b.isk || a.lost - b.lost);
  const pilots = sides.reduce((n, s) => n + s.n, 0), isk = ks.reduce((n, k) => n + k.val, 0), caps = sides.reduce((n, s) => n + s.ships.reduce((m, x) => m + (x.cap ? x.n : 0), 0), 0), loser = sides[sides.length - 1];
  const size = pilots >= 20 || isk >= 5e9 || caps >= 2 ? 'big' : ks.some(k => isStructure(k.v[2])) ? 'structure' : sides.length > 1 && !sides[0].lost && loser.n <= 3 ? 'gank' : 'small';
  return { sys: ks[0].sys, start: ks[0].t, last: ks[ks.length - 1].t, n: ks.length, isk, pilots, size, rank: RANK[size], sides, kills: ks.map(k => ({ id: k.id, t: k.t, ship: k.v[2], corp: k.v[0], val: k.val })).reverse() };
}
module.exports = { fights, GAP, RANK };
