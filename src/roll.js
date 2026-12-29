'use strict';
// Rollowanie: ile masy mogło zostać w dziurze i kto ma skoczyć następny. Czysta arytmetyka, bez sieci. Masy w tysiącach ton (= mln kg).
// Gra losuje całkowitą masę dziury w granicach ±10% i pokazuje tylko progi 50% i 10%, dlatego wynik jest zakresem, a nie liczbą.
const DATA = require('./evedata.json'), M = 1e6, OK = .01;
const hole = code => { const k = String(code || '').trim().toUpperCase(), h = DATA.holes[k]; return h && h[2] && h[3] ? { code: k, cls: h[0], total: h[2] / M, jump: h[3] / M } : null; };
// Dwie rolowaczki, każda na zimno (napęd wyłączony) i na gorąco. Masy poprawia gracz.
const KINDS = ['heavy', 'light'], MASS = { heavy: { cold: 200, hot: 300 }, light: { cold: 20, hot: 100 } };

// Zbiór możliwych (cała masa T, masa zużyta przed nami P) to wielokąt; każda obserwacja odcina jego kawałek: a*T + b*P <= c
function cut(poly, a, b, c) { const out = [], f = p => a * p[0] + b * p[1] - c; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length], x = f(p), y = f(q); if (x <= 1e-9) out.push(p); if ((x < -1e-9 && y > 1e-9) || (x > 1e-9 && y < -1e-9)) { const t = x / (x - y); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return out; }
function solve(total, log, fresh) {
  const top = fresh ? 1e-4 : total * 1.1; let poly = [[total * .9, 0], [total * 1.1, 0], [total * 1.1, top], [total * .9, top]], used = 0; poly = cut(poly, -1, 1, 0);
  for (const e of log) { if (e.k === 'jump') { used += e.mass; poly = cut(poly, -1, 1, -used); } else if (e.k === 'stage') { if (e.v === 0) poly = cut(poly, -.5, 1, -used); else if (e.v === 1) { poly = cut(poly, .5, -1, used); poly = cut(poly, -.9, 1, -used); } else poly = cut(poly, .9, -1, used); } if (!poly.length) return null; }
  const r = poly.map(p => p[0] - p[1] - used); return { lo: Math.max(0, Math.min(...r)), hi: Math.max(0, Math.max(...r)), used };
}
function left(total, log, fresh) {
  const a = solve(total, log, fresh); if (a) return { ...a, odd: false }; const b = fresh && solve(total, log, false); if (b) return { ...b, odd: true };
  // Sprzeczne dane: ktoś skakał bez wpisu. Zostaje to, co gra pokazała ostatnio
  let i = log.length - 1; while (i >= 0 && log[i].k !== 'stage') i--; const c = solve(total, log.slice(Math.max(0, i)), false) || { lo: 0, hi: total * 1.1 }; return { lo: c.lo, hi: c.hi, used: log.reduce((n, e) => n + (e.k === 'jump' ? e.mass : 0), 0), odd: true };
}
const risk = (m, r) => m <= r.lo ? 0 : m >= r.hi ? 1 : (m - r.lo) / (r.hi - r.lo), minus = (r, m) => ({ lo: Math.max(0, r.lo - m), hi: Math.max(0, r.hi - m) });

// ships: [{id, name, cold, hot, far}]. Zasada: nikt nie wychodzi, jeśli dziura może się za nim zamknąć; zamyka ją zawsze powrót do domu
function advise(ships, r, jump) {
  const fits = m => m <= jump, modes = s => [['cold', s.cold], ['hot', s.hot]].filter(x => fits(x[1])), far = ships.filter(s => s.far), home = ships.filter(s => !s.far), again = x => x.hi <= 0 || ships.some(s => fits(s.cold) && risk(s.cold, x) <= OK), say = (kind, s, m, why) => ({ kind, id: s.id, name: s.name, mode: m[0], mass: m[1], risk: risk(m[1], r), why });
  if (!ships.length) return { kind: 'none', why: 'Add the ships you roll with' };
  if (far.length > 1) { const o = far.flatMap(s => modes(s).map(m => ({ s, m, k: risk(m[1], r) }))).sort((a, b) => (a.k > OK) - (b.k > OK) || (a.k > OK ? a.k - b.k : b.m[1] - a.m[1]))[0]; if (o) return say(o.k > OK ? 'risk' : 'back', o.s, o.m, o.k > OK ? `${far.length - 1} more outside, it can close on them` : `${far.length} ships outside, one at a time`); }
  if (far.length) {
    const s = far[0], m = modes(s); if (!m.length) return { kind: 'stop', why: `${s.name} is too heavy for this hole` }; const best = [...m].sort((a, b) => b[1] - a[1]).find(x => again(minus(r, x[1]))) || m[m.length - 1], k = risk(best[1], r);
    return say('back', s, best, k >= 1 ? 'closes the hole, everyone home' : k > 0 ? 'may close the hole, everyone home' : best[0] === 'cold' && m.length > 1 ? 'light, so there is room for one more trip' : 'then check the hole');
  }
  const t = []; for (const s of home) for (const out of modes(s)) { if (risk(out[1], r) > OK) continue; for (const back of modes(s)) { const sum = out[1] + back[1], x = minus(r, sum), p = risk(sum, r); t.push({ s, out, back, p, v: (p >= 1 ? 1000 - sum / 1e3 : again(x) ? 500 + sum / 10 : 400 * p) - out[1] / 1e4 }); } }
  if (t.length) { const b = t.sort((x, y) => y.v - x.v)[0]; return say('go', b.s, b.out, b.p >= 1 ? `then back ${b.back[0]}, that closes it` : b.p > 0 ? `then back ${b.back[0]}, that may close it` : `then back ${b.back[0]}`); }
  const w = home.flatMap(s => modes(s).map(m => ({ s, m, k: risk(m[1], r) }))).sort((a, b) => a.k - b.k || a.m[1] - b.m[1])[0]; if (!w) return { kind: 'stop', why: 'All your ships are too heavy for this hole' };
  return { ...say('stop', w.s, w.m, ''), why: 'It can close behind any of your ships. Let it die of age or use something lighter.' };
}
// Dziennik -> stan: ile rolowaczek jest na zewnątrz, ile masy zostało, co dalej
function view(cfg, mass = MASS) {
  const h = hole(cfg.code), log = cfg.log || [], out = { heavy: 0, light: 0 }; for (const e of log) if (out[e.id] !== undefined && (e.k === 'jump' || e.k === 'side')) out[e.id] = Math.max(0, out[e.id] + (e.far ? 1 : -1));
  const m = k => ({ ...MASS[k], ...(mass || {})[k] }), kinds = KINDS.map(k => ({ id: k, name: k === 'heavy' ? 'Heavy' : 'Light', ...m(k), out: out[k] })); if (!h) return { hole: null, kinds };
  // Dla doradcy: w domu zawsze czeka po jednej z każdego rodzaju, a każda z zewnątrz musi wrócić
  const ships = kinds.flatMap(k => [{ ...k, far: false }, ...Array.from({ length: k.out }, () => ({ ...k, far: true }))]), r = left(h.total, log, !!cfg.fresh), last = [...log].reverse().find(e => e.k === 'stage'), i = log.lastIndexOf(last), closed = log.some(e => e.k === 'closed');
  return { hole: h, kinds: kinds.map(k => ({ ...k, risk: { cold: risk(k.cold, r), hot: risk(k.hot, r) }, fits: { cold: k.cold <= h.jump, hot: k.hot <= h.jump } })), left: closed ? { ...r, lo: 0, hi: 0 } : r, stage: last ? last.v : null, stale: !!last && log.slice(i + 1).some(e => e.k === 'jump'), jumps: log.filter(e => e.k === 'jump').length, fresh: !!cfg.fresh, closed, next: closed ? null : advise(ships, r, h.jump) };
}
module.exports = { hole, MASS, KINDS, solve, left, risk, advise, view };
