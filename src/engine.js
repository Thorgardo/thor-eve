'use strict';
const SEC = 1000;
const blankSec = () => ({ out: 0, in: 0, rep: 0, repOut: 0, neut: 0 });

class Fight {
  constructor(t) {
    this.start = t; this.end = t; this.sec = new Map();
    this.out = this.in = this.repIn = this.repOut = this.neutIn = this.neutOut = this.bounty = 0;
    this.shots = { out: {}, in: {} };
    this.ships = new Map(); this.weapons = new Map(); this.logi = new Map(); this.tackle = [];
  }
  bucket(t) { const s = Math.floor(t / SEC); let b = this.sec.get(s); if (!b) this.sec.set(s, b = blankSec()); return b; }
  ship(w) {
    let s = this.ships.get(w.name);
    if (!s) this.ships.set(w.name, s = { name: w.name, ship: w.ship, corp: w.corp, player: w.player, out: 0, in: 0, hits: 0, miss: 0, inHits: 0, inMiss: 0, neut: 0, tackle: 0, first: null, last: null });
    if (!s.ship && w.ship) { s.ship = w.ship; s.corp = w.corp; s.player = true; }
    return s;
  }
  add(e) {
    if (e.t > this.end) this.end = e.t;
    const b = this.bucket(e.t);
    if (e.type === 'dmg' || e.type === 'miss') {
      const s = this.ship(e.who); if (s.first === null) s.first = e.t; s.last = e.t;
      const q = e.type === 'miss' ? 'Miss' : (e.quality || 'Hits');
      this.shots[e.dir][q] = (this.shots[e.dir][q] || 0) + 1;
      if (e.type === 'dmg') { this[e.dir] += e.amount; b[e.dir] += e.amount; s[e.dir] += e.amount; }
      if (e.dir === 'out') {
        e.type === 'dmg' ? s.hits++ : s.miss++;
        let w = this.weapons.get(e.weapon || '?'); if (!w) this.weapons.set(e.weapon || '?', w = { name: e.weapon || '?', dmg: 0, hits: 0, miss: 0, max: 0 });
        if (e.type === 'dmg') { w.dmg += e.amount; w.hits++; w.max = Math.max(w.max, e.amount); } else w.miss++;
      } else e.type === 'dmg' ? s.inHits++ : s.inMiss++;
    } else if (e.type === 'rep') {
      if (e.dir === 'in') { this.repIn += e.amount; b.rep += e.amount; } else { this.repOut += e.amount; b.repOut += e.amount; }
      let l = this.logi.get(e.who.name); if (!l) this.logi.set(e.who.name, l = { name: e.who.name, ship: e.who.ship, in: 0, out: 0 });
      l[e.dir] += e.amount;
    } else if (e.type === 'neut') {
      if (e.dir === 'in') { this.neutIn += e.amount; b.neut += e.amount; this.ship(e.who).neut += e.amount; } else this.neutOut += e.amount;
    } else if (e.type === 'tackle') {
      if (e.dir === 'in') this.ship(e.src).tackle++;
      if (this.tackle.length < 300) this.tackle.push({ t: e.t, kind: e.kind, src: e.src.name, dst: e.dst.name });
    } else if (e.type === 'jam') { const s = this.ship(e.who); s.jam = (s.jam || 0) + 1; }
  }
  get seconds() { return Math.max(1, Math.round((this.end - this.start) / SEC) + 1); }
  summary(id) {
    const n = this.seconds;
    const top = [...this.ships.values()].sort((a, b) => b.out + b.in - a.out - a.in);
    return { id, start: this.start, end: this.end, seconds: n, out: this.out, in: this.in, repIn: this.repIn, repOut: this.repOut, bounty: this.bounty,
      dpsOut: this.out / n, dpsIn: this.in / n, players: top.some(s => s.player), top: top.slice(0, 3).map(s => s.ship ? `${s.name} (${s.ship})` : s.name), shipCount: top.length };
  }
}

const STARTS = new Set(['dmg', 'miss', 'rep', 'neut', 'jam']);
let SEQ = 1;

class CharState {
  constructor(id, name, opts) {
    this.id = id; this.name = name; this.opts = opts; // opts: { window, gap } współdzielone z ustawieniami
    this.fights = []; this.recent = []; this.fleet = []; this.reloads = new Map(); this.gone = new Map();
    this.status = {}; this.system = ''; this.bounties = []; this.lastEvent = 0; this.lastCombat = 0; this.lastByWeapon = new Map(); this.alerts = []; this.unknown = 0;
  }
  get fight() { return this.fights[this.fights.length - 1]; }
  alert(kind, text, t) { this.alerts.push({ id: SEQ++, kind, text, t }); if (this.alerts.length > 60) this.alerts.shift(); }

  ingest(e, live) {
    this.lastEvent = Math.max(this.lastEvent, e.t);
    const f0 = this.fight, open = f0 && e.t - f0.end <= this.opts.gap * SEC;
    if (STARTS.has(e.type) || (e.type === 'tackle' && e.dir !== 'other')) {
      let f = f0;
      if (!open) { f = new Fight(e.t); this.fights.push(f); }
      f.add(e); this.lastCombat = e.t;
    } else if (e.type === 'tackle' && open) { const end = f0.end; f0.add(e); f0.end = end; }

    if (e.type === 'dmg' || e.type === 'miss' || e.type === 'rep' || e.type === 'neut') {
      this.recent.push({ id: SEQ++, t: e.t, type: e.type, dir: e.dir, amount: e.amount || 0, name: e.who.name, quality: e.quality || '' });
      if (this.recent.length > 4000) this.recent.splice(0, 1500);
    }
    if ((e.type === 'dmg' || e.type === 'miss') && e.dir === 'out') { if (e.weapon) this.lastByWeapon.set(e.weapon, e.who.name); this.gone.delete(e.who.name); }

    switch (e.type) {
      case 'tackle': {
        const what = e.kind === 'scramble' ? 'Scram' : 'Point';
        if (e.dir === 'in') { if (live && !(this.status.tackle && e.t - this.status.tackle.t < 20 * SEC)) this.alert('tackle', `${what}: ${e.src.name}${e.src.ship ? ' (' + e.src.ship + ')' : ''}`, e.t); this.status.tackle = { t: e.t, who: e.src.name, kind: e.kind }; }
        this.pushFleet({ t: e.t, kind: 'tackle', who: e.dir === 'out' ? this.name : e.src.name, ship: e.src.ship, what, target: e.dir === 'in' ? this.name : e.dst.name, targetShip: e.dst.ship, n: 1 });
        break;
      }
      case 'jam': if (live && !(this.status.jam && e.t - this.status.jam.t < 10 * SEC)) this.alert('jam', `Jam: ${e.who.name}`, e.t); this.status.jam = { t: e.t, who: e.who.name }; break;
      case 'neut': if (e.dir === 'in' && e.amount > 0) { if (live && !(this.status.neut && e.t - this.status.neut.t < 30 * SEC)) this.alert('neut', `Neut: ${e.who.name}`, e.t); this.status.neut = { t: e.t, who: e.who.name }; } break;
      case 'rep': this.pushFleet({ t: e.t, kind: 'rep', who: e.dir === 'in' ? e.who.name : this.name, ship: e.dir === 'in' ? e.who.ship : '', what: { shield: 'shield', armor: 'armor', hull: 'hull' }[e.layer], target: e.dir === 'in' ? this.name : e.who.name, targetShip: e.dir === 'out' ? e.who.ship : '', amount: e.amount, n: 1 }); break;
      case 'reload': this.reloads.set(e.module, { module: e.module, charge: e.charge, start: e.t, end: e.t + e.seconds * SEC }); break;
      case 'empty': if (live) this.alert('ammo', `Out of ammo: ${e.module}`, e.t); break;
      case 'lowcap': if (live) this.alert('cap', 'Low capacitor', e.t); break;
      case 'gone': { const n = this.lastByWeapon.get(e.module); if (n) this.gone.set(n, e.t); break; }
      case 'bounty': this.bounties.push({ t: e.t, amount: e.amount }); if (f0 && e.t - f0.end <= 60 * SEC) f0.bounty += e.amount; break;
      case 'system': this.system = e.system; break;
      case 'unknown': this.unknown++; break;
    }
  }
  pushFleet(x) {
    // Kolejne cykle tego samego modułu sklejamy w jeden wpis
    for (let i = this.fleet.length - 1; i >= Math.max(0, this.fleet.length - 12); i--) {
      const p = this.fleet[i];
      if (p.kind === x.kind && p.who === x.who && p.target === x.target && p.what === x.what && x.t - (p.tEnd || p.t) <= 60 * SEC) { p.tEnd = x.t; p.n++; if (x.amount) p.amount += x.amount; return; }
    }
    this.fleet.push(x); if (this.fleet.length > 1500) this.fleet.splice(0, 300);
  }

  rates(now) {
    const w = this.opts.window, from = now - w * SEC, r = { out: 0, in: 0, rep: 0, repOut: 0, neut: 0 };
    for (let i = this.recent.length - 1; i >= 0; i--) {
      const e = this.recent[i]; if (e.t > now) continue; if (e.t <= from - 5 * SEC) break; if (e.t <= from) continue;
      if (e.type === 'dmg') r[e.dir] += e.amount; else if (e.type === 'rep') r[e.dir === 'in' ? 'rep' : 'repOut'] += e.amount; else if (e.type === 'neut' && e.dir === 'in') r.neut += e.amount;
    }
    for (const k in r) r[k] /= w;
    return r;
  }

  snapshot(now, span = 180) {
    const w = this.opts.window, nowS = Math.floor(now / SEC), n = span + w, a = nowS - n + 1;
    const series = { out: new Array(n).fill(0), in: new Array(n).fill(0), rep: new Array(n).fill(0) };
    const ships = new Map(), q = {}; let shots = 0;
    for (const f of this.fights.slice(-8)) for (const [s, b] of f.sec) { const i = s - a; if (i >= 0 && i < n) { series.out[i] += b.out; series.in[i] += b.in; series.rep[i] += b.rep; } }
    const keep = 45 * SEC, hits = [];
    for (let i = this.recent.length - 1; i >= 0; i--) {
      const e = this.recent[i]; if (e.t < now - keep - 5 * SEC) break; if (e.t < now - keep || e.type === 'rep') continue;
      let s = ships.get(e.name); if (!s) ships.set(e.name, s = { name: e.name, out: 0, in: 0, last: e.t, lastOut: 0 });
      s.last = Math.max(s.last, e.t);
      if (e.dir === 'out' && e.type !== 'neut') { s.lastOut = Math.max(s.lastOut, e.t); if (e.t > now - 30 * SEC) { shots++; const k = e.type === 'miss' ? 'Miss' : e.quality || 'Hits'; q[k] = (q[k] || 0) + 1; } }
      if (e.type === 'dmg' && e.t > now - w * SEC) s[e.dir] += e.amount / w;
      if (e.t > now - 4 * SEC && e.type !== 'neut') hits.push(e);
    }
    const f = this.fight, active = f && now - f.end <= this.opts.gap * SEC;
    const list = [...ships.values()].map(s => { const x = f && f.ships.get(s.name); const g = this.gone.get(s.name); return { ...s, ship: x ? x.ship : '', corp: x ? x.corp : '', totalOut: x ? x.out : 0, totalIn: x ? x.in : 0, hits: x ? x.hits : 0, miss: x ? x.miss : 0, first: x ? x.first || 0 : 0, tackle: x ? x.tackle : 0, neut: x ? x.neut : 0, jam: x ? x.jam || 0 : 0, gone: !!g && g >= s.lastOut }; });
    const st = {};
    for (const [k, ttl] of [['tackle', 12], ['jam', 20], ['neut', 12]]) { const s = this.status[k]; if (s && now - s.t < ttl * SEC && now >= s.t - 2 * SEC) st[k] = { ...s, ago: Math.max(0, Math.round((now - s.t) / SEC)) }; }
    const hour = this.bounties.filter(b => b.t > now - 3600 * SEC);
    return {
      id: this.id, name: this.name, system: this.system, now, window: w, t0: a * SEC, series, rates: this.rates(now), ships: list, hits, status: st,
      quality: q, shots, hint: hint(q, shots), fight: f ? { ...f.summary(this.fights.length - 1), active, shots: f.shots, weapons: [...f.weapons.values()].sort((x, y) => y.dmg - x.dmg).slice(0, 8), logi: [...f.logi.values()].slice(0, 8), peak: peak(f, w) } : null,
      reloads: [...this.reloads.values()].filter(r => r.end > now && r.start <= now + 2 * SEC).map(r => ({ ...r, left: (r.end - now) / SEC, total: (r.end - r.start) / SEC })),
      alerts: this.alerts.filter(x => now - x.t < 15 * SEC), iskHour: hour.reduce((s, b) => s + b.amount, 0), iskTotal: this.bounties.reduce((s, b) => s + b.amount, 0), unknown: this.unknown,
    };
  }
}

function peak(f, w) {
  const a = Math.floor(f.start / SEC), n = f.seconds; if (n > 7200) return { out: 0, in: 0 };
  let so = 0, si = 0, po = 0, pi = 0; const g = i => f.sec.get(a + i);
  for (let i = 0; i < n; i++) { const b = g(i), c = i >= w ? g(i - w) : null; if (b) { so += b.out; si += b.in; } if (c) { so -= c.out; si -= c.in; } if (so > po) po = so; if (si > pi) pi = si; }
  return { out: po / w, in: pi / w };
}

// Wskazówka z rozkładu trafień (dotyczy działek i dron: rakiety zawsze logują "Hits")
function hint(q, shots) {
  if (shots < 12) return '';
  const miss = (q.Miss || 0) / shots, weak = ((q.Grazes || 0) + (q['Glances Off'] || 0)) / shots, good = ((q.Wrecks || 0) + (q.Smashes || 0) + (q.Penetrates || 0)) / shots;
  if (miss > 0.35) return `${Math.round(miss * 100)}% misses: target is outside your tracking or falloff`;
  if (miss + weak > 0.5) return `${Math.round((miss + weak) * 100)}% weak hits: lower the angular velocity or change range`;
  if (good > 0.6) return `Great application: ${Math.round(good * 100)}% strong hits`;
  return '';
}
module.exports = { CharState, Fight, hint };
