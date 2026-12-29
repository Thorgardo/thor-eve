'use strict';
// Czysta analiza killi z jednego systemu: kto mieszka, kiedy gra, czym lata, co się działo. Bez sieci i bez zegara w środku.
const { group, category, DICTOR, CAPITAL } = require('./dscan');
const H = 3600e3, D = 24 * H, W = 7 * D;
const npcCorp = c => !c || c < 2000000; const isStructure = t => category(t) === 65 || group(t) === 365;
const HOMELY = new Set([28, 463, 543, 380, 883, 1202, 941]); // hauler, barka, exhumer: tym się lata po własnej dziurze
const SOFT = new Set([28, 463, 543, 380, 883, 1202, 941, 1283, 830, 513, 902]); // cele, które same nie walczą: haulery, górnicy, skanerzy
const CLOAKY = new Set([830, 834, 833, 898, 963, 1202]);
// zKillboard i kanał R2Z2 podają ten sam kill w trochę innym opakowaniu
const BOMBS = new Set(require('./bombs.json')); // smartbomby
function slim(raw) {
  const k = raw.killmail || raw.esi || raw, z = raw.zkb || k.zkb || {}, v = k.victim; if (!v || !k.killmail_time) return null;
  return { id: raw.killmail_id || k.killmail_id, t: Date.parse(k.killmail_time), sys: k.solar_system_id, val: Math.round(z.totalValue || 0), npc: !!z.npc || k.attackers.every(a => npcCorp(a.corporation_id) && !a.character_id), loc: z.locationID || 0, ...(k.attackers.some(a => BOMBS.has(a.weapon_type_id)) ? { sb: true } : {}),
    v: [v.corporation_id || 0, v.alliance_id || 0, v.ship_type_id || 0, v.character_id || 0], a: k.attackers.map(a => [a.corporation_id || 0, a.alliance_id || 0, a.ship_type_id || 0, a.character_id || 0]) };
}
function merge(...lists) { const m = new Map(); for (const l of lists) for (const k of l) if (k) m.set(k.id, k); return [...m.values()].sort((a, b) => b.t - a.t); }

function corps(kills, now) {
  const m = new Map();
  const get = (c, a, t) => { let x = m.get(c); if (!x) m.set(c, x = { corp: c, alliance: a, weeks: new Set(), days: new Set(), first: t, last: t, kills: 0, losses: 0, pilots: new Set(), structUse: 0, structLoss: 0, lastStruct: 0, lastStructLoss: 0, homely: 0, big: 0 }); if (t >= x.last) { x.last = t; x.alliance = a; } x.first = Math.min(x.first, t); x.weeks.add(Math.floor((now - t) / W)); x.days.add(Math.floor(t / D)); return x; };
  for (const k of kills) {
    if (!npcCorp(k.v[0])) {
      const x = get(k.v[0], k.v[1], k.t); x.losses++; if (k.v[3]) x.pilots.add(k.v[3]);
      if (isStructure(k.v[2])) { x.structLoss++; x.lastStructLoss = Math.max(x.lastStructLoss, k.t); } else if (HOMELY.has(group(k.v[2]))) x.homely++;
    }
    const seen = new Set();
    for (const a of k.a) { if (npcCorp(a[0])) continue; const x = get(a[0], a[1], k.t); if (!seen.has(a[0])) { seen.add(a[0]); x.kills++; } if (a[3]) x.pilots.add(a[3]);
      // Struktura na liście atakujących należy do tego corpa i stała tu w tej chwili
      if (isStructure(a[2])) { x.structUse++; x.lastStruct = Math.max(x.lastStruct, k.t); } }
  }
  return m;
}
function residents(kills, now, evs = []) {
  const out = [], passing = [];
  for (const x of corps(kills, now).values()) {
    const recent = [...x.weeks].filter(w => w < 13).length, all = x.weeks.size, age = now - x.last, why = [];
    const struct = x.lastStruct > x.lastStructLoss && now - x.lastStruct < 180 * D, evicted = x.structLoss > 0 && x.lastStructLoss >= x.lastStruct && now - x.lastStructLoss < 180 * D;
    if (struct) why.push(`its structure fired here ${ago(now - x.lastStruct)}`); if (x.structLoss) why.push(`lost ${x.structLoss} structure${x.structLoss > 1 ? 's' : ''} here, last ${ago(now - x.lastStructLoss)}`);
    why.push(`active in ${recent} of the last 13 weeks`); if (x.homely) why.push(`${x.homely} hauler or mining losses`);
    let level = '';
    if ((struct && recent >= 2 && age < 45 * D) || (recent >= 6 && age < 21 * D)) level = 'high';
    else if ((struct && age < 120 * D) || (recent >= 4 && age < 30 * D) || (recent >= 2 && x.homely >= 2 && age < 45 * D)) level = 'medium';
    else if (recent >= 3 || (all >= 6 && age < 120 * D) || (x.structLoss && now - x.lastStructLoss < 180 * D)) level = 'low';
    // Strata struktury i cisza potem: raczej już ich tu nie ma
    const left = evicted && x.last - x.lastStructLoss < 3 * D && now - x.lastStructLoss > 7 * D; if (left) { level = level && 'low'; why.push('silent since, may have been evicted'); }
    // Walka o struktury miesza obraz: wyrzuceni giną tu masowo, a napastnicy wyglądają na stałych bywalców
    const lost = evs.find(e => now - e.end < 90 * D && e.lost.includes(x.corp)), hit = evs.find(e => now - e.end < 60 * D && e.by.includes(x.corp) && x.first > e.start - 3 * D); let gone = left;
    if (lost && !left && age > 4 * D && x.last < lost.end + 10 * D) { gone = true; level = level && 'low'; why.unshift(`evicted ${ago(now - lost.end)}`); }
    else if (hit && !lost) { level = struct ? 'medium' : ''; why.unshift(struct ? `took part in the eviction ${ago(now - hit.end)}, may be the new owner` : `came for the eviction ${ago(now - hit.end)}`); }
    const r = { corp: x.corp, alliance: x.alliance, level, why, recent, kills: x.kills, losses: x.losses, pilots: x.pilots.size, first: x.first, last: x.last, left: gone };
    if (level) out.push(r); else if (age < 30 * D) passing.push(r);
  }
  const L = { high: 0, medium: 1, low: 2 }; out.sort((a, b) => L[a.level] - L[b.level] || b.recent - a.recent || b.last - a.last); passing.sort((a, b) => b.last - a.last);
  return { residents: out.slice(0, 8), passing: passing.slice(0, 8), passingCount: passing.length };
}
function ago(ms) { const h = ms / H; return h < 1 ? Math.max(0, Math.round(ms / 60e3)) + ' min ago' : h < 48 ? Math.round(h) + ' h ago' : Math.round(h / 24) + ' days ago'; }

const ZONES = [['US', 2], ['AU / Asia', 10], ['RU', 15.5], ['EU', 19.5]];
function rhythm(kills, ids, now) {
  const hours = new Array(24).fill(0), days = new Array(7).fill(0), seen = new Set(); let n = 0;
  for (const k of kills) { if (now - k.t > 120 * D || (ids.size && !ids.has(k.v[0]) && !k.a.some(a => ids.has(a[0])))) continue; // Jedna bitwa to jeden wpis: liczymy godziny, w których coś się działo, a nie pojedyncze kille
    const slot = Math.floor(k.t / H); if (seen.has(slot)) continue; seen.add(slot); const d = new Date(k.t); hours[d.getUTCHours()]++; days[(d.getUTCDay() + 6) % 7]++; n++; }
  if (n < 8) return { hours, days, n, peak: null, zone: '', now: null };
  let best = 0, at = 0; for (let h = 0; h < 24; h++) { let s = 0; for (let i = 0; i < 6; i++) s += hours[(h + i) % 24]; if (s > best) { best = s; at = h; } }
  const mid = (at + 3) % 24, gap = z => Math.min(Math.abs(z - mid), 24 - Math.abs(z - mid)), zone = [...ZONES].sort((a, b) => gap(a[1]) - gap(b[1]))[0][0];
  const h = new Date(now).getUTCHours(), near = (hours[h] + hours[(h + 23) % 24] + hours[(h + 1) % 24]) / n; // 3 h z 24 to przeciętnie 12,5%
  return { hours, days, n, peak: [at, (at + 6) % 24], share: best / n, zone, now: near > .18 ? 'high' : near < .06 ? 'low' : 'normal' };
}
function fleet(kills, ids, now, own) {
  const m = new Map(), flag = { dictor: 0, capital: 0, cloaky: 0, soft: 0 }; let sizes = [];
  for (const k of kills) {
    if (now - k.t > 120 * D) continue; const here = new Set(); let n = 0;
    const put = (c, t) => { if (!t || category(t) !== 6 || group(t) === 29 || (ids.size ? !ids.has(c) : own.has(c)) || npcCorp(c)) return; m.set(t, (m.get(t) || 0) + 1); const g = group(t); if (DICTOR.has(g)) here.add('dictor'); if (CAPITAL.has(g)) here.add('capital'); if (CLOAKY.has(g)) here.add('cloaky'); };
    for (const a of k.a) { put(a[0], a[2]); if (a[3] && (ids.size ? ids.has(a[0]) : !own.has(a[0]))) n++; } put(k.v[0], k.v[2]); if (SOFT.has(group(k.v[2])) && (ids.size ? ids.has(k.v[0]) : !own.has(k.v[0]))) flag.soft++; for (const f of here) flag[f]++; if (n) sizes.push(n);
  }
  sizes.sort((a, b) => a - b);
  return { ships: [...m].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([type, n]) => ({ type, n })), ...flag, gang: sizes.length ? sizes[sizes.length >> 1] : 0, maxGang: sizes[sizes.length - 1] || 0 };
}
// Struktury stracone w jednej walce (przerwa do 3 dni): kto stracił i kto strzelał najczęściej
function evictions(kills) {
  const out = [], name = l => top(l).slice(0, 3).map(x => x[0]);
  for (const k of [...kills].reverse()) { if (category(k.v[2]) !== 65 || k.a.filter(a => a[3]).length < 3) continue; let e = out[out.length - 1]; if (!e || k.t - e.end > 3 * D) out.push(e = { start: k.t, end: k.t, isk: 0, n: 0, l: [], b: [] }); e.end = k.t; e.isk += k.val; e.n++; e.l.push(k.v[0]); e.b.push(...new Set(k.a.map(a => npcCorp(a[0]) ? 0 : a[0]))); }
  return out.map(({ l, b, ...e }) => ({ ...e, lost: name(l), by: name(b) })).reverse();
}
const top = l => { const m = new Map(); for (const x of l) if (x) m.set(x, (m.get(x) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
const brief = k => ({ id: k.id, t: k.t, val: k.val, ship: k.v[2], corp: k.v[0], alliance: k.v[1], pilots: k.a.filter(a => a[3]).length, by: (top(k.a.map(a => npcCorp(a[0]) ? 0 : a[0]))[0] || [0])[0], with: top(k.a.map(a => a[2])).slice(0, 3).map(([type, n]) => ({ type, n })) });

// own = nasze corpy: ich kille nie są zagrożeniem, ale zostają w statystyce
function profile(all, now, { wspace = true, since = 0, own = new Set(), apex = [] } = {}) {
  const kills = all.filter(k => !k.npc), within = ms => kills.filter(k => now - k.t < ms);
  const evs = evictions(kills), r = wspace ? residents(kills, now, [...apex, ...evs.filter(e => e.n >= 2 || e.isk > 5e9)]) : { residents: [], passing: [], passingCount: 0 };
  const live = r.residents.filter(x => !x.left && x.level !== 'low'), ids = new Set((live.length ? live : r.residents).filter(x => !own.has(x.corp)).map(x => x.corp));
  const count = ms => { const l = within(ms); return { n: l.length, isk: l.reduce((s, k) => s + k.val, 0) }; };
  const structures = kills.filter(k => isStructure(k.v[2])).slice(0, 6).map(brief), hot = within(2 * H).map(brief);
  return { ...r, rhythm: rhythm(kills, ids, now), fleet: fleet(kills, ids, now, own), foeHot: within(2 * H).filter(k => k.a.some(a => a[3] && !npcCorp(a[0]) && !own.has(a[0]))).map(brief), day: count(D), week: count(W), month: count(30 * D), hot, recent: kills.slice(0, 12).map(brief), structures, evictions: evs, last: kills.length ? kills[0].t : 0, total: kills.length, since };
}
// Werdykt zawsze z powodami, żeby scout mógł się z nim nie zgodzić
function verdict(p, { scan = null, scanAge = Infinity, own = new Set() } = {}) {
  let s = 0; const why = [], add = (n, t) => { s += n; why.push(t); };
  const foes = p.hot.filter(k => k.by && !own.has(k.by)); if (foes.length) add(5, `${foes.length} kill${foes.length > 1 ? 's' : ''} in the last 2 h, up to ${Math.max(...foes.map(k => k.pilots))} attackers`); else if (p.day.n) add(p.day.n >= 10 ? 4 : 2, `${p.day.n} kill${p.day.n > 1 ? 's' : ''} in the last 24 h`);
  const res = p.residents.filter(r => !own.has(r.corp) && !r.left && r.level !== 'low'); if (res.length) { add(1, `${res.length} likely resident corp${res.length > 1 ? 's' : ''}`); if (p.rhythm.now === 'high') add(2, 'this is their active time'); else if (p.rhythm.now === 'low') add(-1, 'they are rarely active at this hour'); }
  // Historia statków mówi, czym mogą przylecieć, a nie że już tu są, więc razem waży najwyżej 2
  const hist = [[p.fleet.dictor >= 2, `interdictors seen on ${p.fleet.dictor} kills`], [p.fleet.capital >= 2, `capitals seen on ${p.fleet.capital} kills`], [p.fleet.cloaky >= 3, `cloaky ships on ${p.fleet.cloaky} kills`]].filter(x => x[0]); s += Math.min(2, hist.length); why.push(...hist.map(x => x[1]));
  if (scan && scanAge < 10 * 60e3) { const c = scan.ships.filter(x => x.combat).reduce((n, x) => n + x.n, 0); if (c) add(Math.min(4, 1 + c), `${c} combat ship${c > 1 ? 's' : ''} on your last d-scan`); if (scan.probes) add(3, `${scan.probes} probe${scan.probes > 1 ? 's' : ''} on your last d-scan`); if (scan.bubbles) add(1, 'bubbles on your last d-scan'); }
  const level = s >= 5 ? 'danger' : s >= 2 ? 'caution' : p.total < 3 ? 'unknown' : 'quiet';
  if (level === 'unknown') why.push('almost no kills on record, which does not mean the hole is empty'); else if (level === 'quiet' && !p.day.n) why.push(p.last ? `last kill ${ago(p.now - p.last)}` : 'no kills on record');
  return { level, score: s, why };
}
// Potencjał PvP: czy da się tu teraz znaleźć cel lub walkę. To co innego niż ryzyko: blob daje ryzyko, a nie dobrą walkę.
// mine = typy statków naszych postaci w tym systemie, crew = ile postaci mamy do dyspozycji
function pvp(p, { scan = null, scanAge = Infinity, own = new Set(), mine = [], crew = 3 } = {}) {
  const why = [], add = (n, t) => why.push([n, t]), foes = p.residents.filter(r => !own.has(r.corp) && !r.left && r.level !== 'low'); let now = false, soft = 0, fight = 0;
  if (scan && scanAge < 10 * 60e3) {
    const left = [...mine]; let empty = true;
    for (const s of scan.ships) { let n = s.n; for (let i; n && (i = left.indexOf(s.id)) >= 0; n--) left.splice(i, 1); if (!n) continue; empty = false; if (SOFT.has(group(s.id))) soft += n; else if (s.combat) fight += n; }
    if (soft) { now = true; add(4, `${soft} easy target${soft > 1 ? 's' : ''} on scan`); } if (fight) { now = true; add(3, `${fight} combat ship${fight > 1 ? 's' : ''} on scan`); } if (scan.probes) { now = true; add(1, 'someone is probing'); } if (empty) add(-2, 'nobody on scan');
  }
  const hot = p.foeHot[0]; if (hot) { const fresh = p.now - hot.t < 45 * 60e3; now = now || fresh; add(fresh ? 4 : 2, `${hot.pilots} hunting ${ago(p.now - hot.t)}`); }
  if (foes.length) { const r = p.rhythm; if (r.now === 'high') { now = true; add(3, 'residents active now'); } else if (r.now === 'low') add(-2, `asleep, try ${String(r.peak[0]).padStart(2, '0')}-${String(r.peak[1]).padStart(2, '0')} EVE`); else add(1, 'has residents'); } else if (p.total >= 3) add(-1, 'only passers-by');
  if (p.week.n >= 5) add(1, `${p.week.n} kills in 7 days`); else if (!p.week.n) add(-1, 'no kills in 7 days');
  if (p.fleet.soft >= 3) add(1, `loses haulers or miners (${p.fleet.soft})`);
  const gang = Math.max(p.fleet.gang, fight), blob = gang > Math.max(crew * 2, 5); if (blob) add(-2, `gangs of ${gang}, you have ${crew}`); else if (p.fleet.gang && foes.length) add(1, `usual gang ${p.fleet.gang}`);
  const score = why.reduce((s, w) => s + w[0], 0); let level = score >= 5 ? 'high' : score >= 2 ? 'medium' : 'low';
  if (level === 'high' && (!now || blob)) level = 'medium'; // bez śladu obecności teraz to tylko nadzieja na walkę
  if (!now && !hot && !foes.length) level = 'low';
  if (p.total < 3 && !scan && !hot) level = 'unknown';
  why.sort((a, b) => (level === 'low' ? a[0] - b[0] : Math.abs(b[0]) - Math.abs(a[0])));
  return { level, score, kind: level === 'low' || level === 'unknown' ? '' : blob ? 'outnumbered' : soft || (!fight && !(hot && now) && foes.length && p.fleet.soft >= 3 && p.fleet.gang <= 2) ? 'gank' : 'fight', why: level === 'unknown' ? ['too little data'] : why.map(w => w[1]) };
}
module.exports = { rhythm, SOFT, CLOAKY, slim, merge, profile, verdict, pvp, ago, npcCorp, isStructure };
