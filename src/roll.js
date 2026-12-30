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
  const r = poly.map(p => p[0] - p[1] - used); return { lo: Math.max(0, Math.min(...r)), hi: Math.max(0, Math.max(...r)), used, poly, at: used };
}
function left(total, log, fresh) {
  const a = solve(total, log, fresh); if (a) return { ...a, odd: false }; const b = fresh && solve(total, log, false); if (b) return { ...b, odd: true };
  // Sprzeczne dane: ktoś skakał bez wpisu. Zostaje to, co gra pokazała ostatnio
  let i = log.length - 1; while (i >= 0 && log[i].k !== 'stage') i--; const c = solve(total, log.slice(Math.max(0, i)), false) || solve(total, [], false); return { lo: c.lo, hi: c.hi, poly: c.poly, at: c.at, used: log.reduce((n, e) => n + (e.k === 'jump' ? e.mass : 0), 0), odd: true };
}
const risk = (m, r) => m <= r.lo ? 0 : m >= r.hi ? 1 : (m - r.lo) / (r.hi - r.lo), minus = (r, m) => ({ lo: Math.max(0, r.lo - m), hi: Math.max(0, r.hi - m) });

// Plan jak w znanych schematach: całe kursy (wyjście i powrót), a między nimi sprawdzenie, co pokazuje gra, bo próg 50% zdradza prawdziwą masę dziury.
// Zasada: nikt nie wychodzi, jeśli dziura może się za nim zamknąć; zamyka ją zawsze powrót. Z bezpiecznych planów wygrywa ten, który najpewniej zamyka dziurę, potem najkrótszy, a na końcu ten z większym zapasem przy wyjściu (na zimno tam, na gorąco z powrotem, jak w poradnikach).
const area = p => Math.abs(p.reduce((n, a, i) => { const b = p[(i + 1) % p.length]; return n + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const span = (p, u) => { let lo = 1 / 0, hi = -1 / 0; for (const q of p) { const x = q[0] - q[1] - u; if (x < lo) lo = x; if (x > hi) hi = x; } return { lo: Math.max(0, lo), hi: Math.max(0, hi) }; };
const seen = (p, u) => [[0, cut(p, -.5, 1, -u)], [1, cut(cut(p, .5, -1, u), -.9, 1, -u)], [2, cut(p, .9, -1, u)]].filter(x => x[1].length > 2 && area(x[1]) > area(p) * 1e-6);
const LIMIT = 60000; // powyżej tylu stanów (stara dziura o nieznanej masie) dalsze kroki są szacowane; plan i tak liczy się od nowa po każdym kliknięciu
function planner(ships, jump, crit) {
  const memo = new Map(), modes = s => [['cold', s.cold], ['hot', s.hot]].filter(x => x[1] <= jump), big = ships.filter(s => modes(s).length).sort((a, b) => b.cold - a.cold)[0], TRIP = big && big.cold >= 100 ? 10 : .5; let work = 0; // dodatkowy kurs ciężką ma sens, gdy podnosi szansę zamknięcia o ponad 1%
  // Po powrocie: część możliwości to zamknięta dziura, resztę dzieli to, co pokaże gra
  function after(p, u, dep) { const all = area(p), open = cut(p, -1, 1, -u), k = open.length > 2 ? area(open) / all : 0; if (k < 1e-6) return { v: crit ? 0 : 1000, close: 1, ways: [] }; const ways = seen(open, u).map(([st, q]) => ({ st, w: area(q) / all, best: crit && st === 2 ? { v: 1000, trip: null, done: true } : home(q, u, dep + 1) })); return { v: (crit ? 0 : 1000) * (1 - k) + ways.reduce((n, x) => n + x.w * x.best.v, 0), close: 1 - k, ways }; }
  function home(p, u, dep) {
    const id = dep + '|' + u + '|' + p.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(';'); if (memo.has(id)) return memo.get(id); let best = { v: 0, trip: null }; memo.set(id, best); const r = span(p, u); if (dep > 32) return best; if (++work > LIMIT) { best = { v: r.hi > 0 && big ? Math.max(0, 850 - TRIP * (r.lo + r.hi) / 2 / (big.cold * 2.5)) : 0, trip: null }; memo.set(id, best); return best; }
    for (const s of ships) { if (big && s !== big && modes(big).length > 0 && r.lo > big.hot * 2) continue; for (const out of modes(s)) { if (out[1] > r.lo + 1e-6) continue; for (const back of modes(s)) { if (out[0] === 'hot' && back[0] === 'cold') continue; const a = after(p, u + out[1] + back[1], dep), v = a.v - TRIP + Math.min(100, r.lo - out[1]) / 1e3 + (out[0] !== back[0] ? .03 : out[0] === 'hot' ? .02 : 0); if (v > best.v) best = { v, trip: { s, out, back }, after: a }; } } } // na gorąco i z powrotem na zimno waży tyle samo co odwrotnie, a wyjście jest groźniejsze
    memo.set(id, best); return best;
  }
  const back = (s, p, u) => modes(s).map(m => ({ m, after: after(p, u + m[1], 0) })).sort((a, b) => b.after.v - a.after.v || b.m[1] - a.m[1])[0];
  return { home: (p, u) => home(p, u, 0), back };
}
// Drzewo planu na płaską listę kursów do pierwszego miejsca, w którym trzeba spojrzeć na dziurę
const row = (t, a) => ({ id: t.s.id, name: t.s.name, out: t.out && t.out[0], back: t.back[0], close: a.close });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function flat(ways, max = 12) {
  if (!ways.length) return { trips: [] }; const list = ways.filter((w, _i, l) => w.w === undefined || w.w >= .01 || l.length < 2).map(w => ({ st: w.st, ...(w.best.trip ? (n => ({ ...n, trips: [row(w.best.trip, w.best.after), ...n.trips] }))(max > 0 ? flat(w.best.after.ways, max - 1) : { trips: [] }) : w.best.done ? { trips: [], done: true } : { trips: [], stuck: true }) }));
  const bare = ({ st, ...x }) => x; if (list.every(x => same(bare(x), bare(list[0])))) return bare(list[0]); return { trips: [], check: list };
}
// Schemat kml: „Rolling Battleship Wormhole Roll/Control Quick Reference Chart” (Algar Thiesant, 2016), dla ciężkiej ok. 200 zimna i 300 gorąca i dziury bez masy.
// c = zimno, h = gorąco, kolejne litery to kolejne skoki (tam, z powrotem, tam…). Liczby skoków są z tabeli; przy mieszanych zimno idzie na wyjście, a gorąco na powrót, i kursy z zimnym wyjściem na koniec, bo tak ryzyko jest najmniejsze.
// [skoki do sprawdzenia, { roll: [ponad 50%, poniżej 50%], crit: [ponad 50%, poniżej 50%] }]. Przy 3000 statek sprawdza dziurę z drugiej strony, dlatego dalej zaczyna się od powrotu
const CHART = { 1000: ['ch', { roll: ['hh', 'hh'], crit: ['ch', 'cc'] }], 2000: ['chch', { roll: ['hhhh', 'chch'], crit: ['chch', 'cccc'] }], 3000: ['hhhhh', { roll: ['hchchch', 'hhhhh'], crit: ['hhhhh', 'cchch'] }], 3300: ['chhhhh', { roll: ['hhhhhh', 'hhchch'], crit: ['hhhhch', 'hhhh'] }] };
const slim = k => k < .005 ? 0 : k; // równe wartości na granicy zakresu to nie ryzyko
const MODE = { c: 'cold', h: 'hot' }, sorted = s => [...s].sort().join('');
// Ile z kolejki już zrobiono: dokładnie po kolei albo inna kolejność, ale ten sam zestaw skoków do końca kolejki
const took = (seq, js) => { const s = js.map(j => j.mode[0]).join(''); return seq.startsWith(s) || (s.length === seq.length && sorted(s) === sorted(seq)); };
function chart(h, log, heavy, r, goal) {
  const c = CHART[Math.round(h.total)], js = log.filter(e => e.k === 'jump'); if (!c || r.odd || Math.abs(heavy.cold - 200) > 20 || Math.abs(heavy.hot - 300) > 30 || heavy.hot > h.jump || js.some((e, i) => e.id !== 'heavy' || e.far !== (i % 2 === 0))) return null;
  const [open, ways] = c, n = open.length, trips = (seq, i, p, u) => { // skoki na wiersze: ryzyko przy wyjściu i szansa zamknięcia przy powrocie, z tego samego rachunku co pasek masy
    const out = []; for (const m of seq) { const mass = heavy[MODE[m]], far = i++ % 2 === 0, k = slim(risk(mass, span(p, u))); u += mass; const q = cut(p, -1, 1, -u); if (far) out.push({ id: 'heavy', name: 'Heavy', out: MODE[m], risk: k }); else { const t = out.length ? out[out.length - 1] : (out.push({ id: 'heavy', name: 'Heavy' }), out[0]); t.back = MODE[m]; t.close = k; } if (q.length > 2) p = q; } return { trips: out, p, u }; };
  if (js.length < n || (js.length === n && !took(open, js))) {
    if (!took(open, js)) return null; const a = trips(open.slice(js.length), js.length, r.poly, r.at), early = log.some(e => e.k === 'stage' && e.v > 0);
    const list = seen(a.p, a.u).filter(([st]) => st < 2 && (!early || st)).map(([st, q]) => ({ st, ...tail(trips(ways[goal][st], n, q, a.u)) })); return { trips: a.trips, check: list };
  }
  if (!took(open, js.slice(0, n))) return null; let at = 0, left = n; while (left) if (log[at++].k === 'jump') left--; // miejsce sprawdzenia w dzienniku
  const rest = log.slice(at), next = rest.findIndex(e => e.k === 'jump'), looks = (next < 0 ? rest : rest.slice(0, next)).filter(e => e.k === 'stage'), before = log.slice(0, at).some(e => e.k === 'stage' && e.v > 0), look = looks.length ? looks[looks.length - 1].v : before ? 1 : null, more = js.slice(n);
  if (look === null) return more.length ? null : { trips: [], check: seen(r.poly, r.at).filter(([st]) => st < 2).map(([st, q]) => ({ st, ...tail(trips(ways[goal][st], n, q, r.at)) })) };
  const seq = ways[goal][look ? 1 : 0]; if (more.length >= seq.length || !took(seq, more)) return null; return tail(trips(seq.slice(more.length), js.length, r.poly, r.at));
  function tail(t) { const end = t.trips[t.trips.length - 1]; return { trips: t.trips, ...(goal === 'crit' ? { done: true } : end && end.close < .99 ? { hic: true } : {}) }; }
}
function advise(ships, r, jump, goal = 'roll', book = null) {
  const fits = m => m <= jump, modes = s => [['cold', s.cold], ['hot', s.hot]].filter(x => fits(x[1])), far = ships.filter(s => s.far), home = ships.filter(s => !s.far), say = (kind, s, m, why, plan) => ({ kind, id: s.id, name: s.name, mode: m[0], mass: m[1], risk: risk(m[1], r), why, plan });
  if (!ships.length) return { kind: 'none', why: 'Add the ships you roll with' };
  if (far.length > 1) { const o = far.flatMap(s => modes(s).map(m => ({ s, m, k: risk(m[1], r) }))).sort((a, b) => (a.k > OK) - (b.k > OK) || (a.k > OK ? a.k - b.k : b.m[1] - a.m[1]))[0]; if (o) return say(o.k > OK ? 'risk' : 'back', o.s, o.m, o.k > OK ? `${far.length - 1} more outside, it can close on them` : `${far.length} ships outside, one at a time`); }
  const all = [...home, ...far].filter((s, i, a) => a.findIndex(x => x.id === s.id) === i), pl = planner(all, jump, goal === 'crit');
  // Tabela ma pierwszeństwo, rachunek masy tylko ostrzega
  if (book) {
    const s = ships.find(x => x.id === 'heavy'), t = book.trips[0]; if (!t) return { kind: 'check', why: 'Show info on the hole and click what it says', stages: book.check.map(x => x.st), plan: book, chart: true };
    const out = !far.length, m = out ? t.out : t.back, k = slim(risk(s[m], r)); return { ...say(out ? 'go' : 'back', s, [m, s[m]], out ? k > 0 ? `The chart says go, but it can close behind you, about ${Math.max(1, Math.round(k * 100))}%. A HIC is safer here.` : '' : k >= .999 ? 'Closes the hole, everyone home' : k > 0 ? 'May close the hole, everyone home' : '', book), chart: true, warn: out && k > 0 };
  }
  if (far.length) {
    const s = far[0]; if (!modes(s).length) return { kind: 'stop', why: `${s.name} is too heavy for this hole` }; const b = pl.back(s, r.poly, r.at), k = b.after.close, f = flat(b.after.ways);
    return say('back', s, b.m, k >= 1 ? 'Closes the hole, everyone home' : k > 0 ? 'May close the hole, everyone home' : '', { ...f, trips: [row({ s, back: b.m }, b.after), ...f.trips] });
  }
  if (goal === 'crit' && span(r.poly, r.at).hi <= 0) return { kind: 'stop', why: '' };
  const f = flat(seen(r.poly, r.at).map(([st, q]) => ({ st, best: pl.home(q, r.at) })));
  if (!f.trips.length && f.check && f.check.some(x => x.trips.length || x.check)) return { kind: 'check', why: 'Show info on the hole and click what it says', stages: f.check.map(x => x.st), plan: f };
  if (f.trips.length) { const t = f.trips[0], s = home.find(x => x.id === t.id); return say('go', s, [t.out, s[t.out]], '', f); }
  const w = home.flatMap(s => modes(s).map(m => ({ s, m, k: risk(m[1], r) }))).sort((a, b) => a.k - b.k || a.m[1] - b.m[1])[0]; if (!w) return { kind: 'stop', why: 'All your ships are too heavy for this hole' };
  return { ...say('stop', w.s, w.m, ''), why: 'It can close behind any of your ships. Let it die of age or use something lighter.' };
}
// Dziennik -> stan: ile rolowaczek jest na zewnątrz, ile masy zostało, co dalej
const kept = new Map(); // to samo pytanie wraca przy każdym odświeżeniu mapy
function view(cfg, mass = MASS) { const k = JSON.stringify([cfg.code, cfg.goal, !!cfg.fresh, cfg.log || [], mass]); if (!kept.has(k)) { if (kept.size > 30) kept.clear(); kept.set(k, look(cfg, mass)); } return kept.get(k); }
function look(cfg, mass) {
  const h = hole(cfg.code), log = cfg.log || [], out = { heavy: 0, light: 0 }; for (const e of log) if (out[e.id] !== undefined && (e.k === 'jump' || e.k === 'side')) out[e.id] = Math.max(0, out[e.id] + (e.far ? 1 : -1));
  const m = k => ({ ...MASS[k], ...(mass || {})[k] }), kinds = KINDS.map(k => ({ id: k, name: k === 'heavy' ? 'Heavy' : 'Light', ...m(k), out: out[k] })); if (!h) return { hole: null, kinds };
  const trips = []; for (const e of log) if (e.k === 'jump' && out[e.id] !== undefined) { const t = !e.far && trips.find(x => x.id === e.id && !x.back); if (t) t.back = e.mode; else trips.push({ id: e.id, name: e.id === 'heavy' ? 'Heavy' : 'Light', [e.far ? 'out' : 'back']: e.mode }); }
  // Dla doradcy: w domu zawsze czeka po jednej z każdego rodzaju, a każda z zewnątrz musi wrócić
  const ships = kinds.flatMap(k => [{ ...k, far: false }, ...Array.from({ length: k.out }, () => ({ ...k, far: true }))]), r = left(h.total, log, !!cfg.fresh), goal = cfg.goal === 'crit' ? 'crit' : 'roll', home = !kinds.some(k => k.out), last = [...log].reverse().find(e => e.k === 'stage'), i = log.lastIndexOf(last), closed = log.some(e => e.k === 'closed');
  return { hole: h, kinds: kinds.map(k => ({ ...k, risk: { cold: risk(k.cold, r), hot: risk(k.hot, r) }, fits: { cold: k.cold <= h.jump, hot: k.hot <= h.jump } })), left: closed ? { ...r, lo: 0, hi: 0 } : r, stage: last ? last.v : null, stale: !!last && log.slice(i + 1).some(e => e.k === 'jump'), jumps: log.filter(e => e.k === 'jump').length, fresh: !!cfg.fresh, closed, trips, goal, next: closed ? null : goal === 'crit' && home && last && last.v === 2 ? { kind: 'done', why: '' } : advise(ships, r, h.jump, goal, cfg.fresh ? chart(h, log, kinds[0], r, goal) : null) };
}
module.exports = { CHART, hole, MASS, KINDS, solve, left, risk, advise, view };
