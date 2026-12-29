'use strict';
// Kampy na bramach: trasa z ESI (tak samo liczy ją Gatecheck) i świeże kille przy bramach ze strumienia zKillboard. Niczego w grze nie ustawia.
const K = require('./kspace.json'), { B } = require('./guard'), { group } = require('./dscan'), { isStructure } = require('./intel');
const MIN = 60e3, HOUR = 60 * MIN, BUBBLER = new Set([541, 894]), HUBS = [30000142, 30002187, 30002659, 30002510, 30002053], isGate = l => l >= 50000000 && l < 51000000, wspace = id => id >= 31000000 && id < 32000000;
const NAME = new Map(K.map(s => [s[0], s])), LOW = K.map(s => [s[1].toLowerCase(), s]);
const sec = id => { const s = NAME.get(id); return s ? s[2] : null; };
// Podpowiedzi po 3 literach: ostatnio używane i huby na górze, potem alfabetycznie
function suggest(q, recent = []) {
  const t = String(q || '').trim().toLowerCase(), top = [...new Set([...recent, ...HUBS])], out = s => ({ id: s[0], name: s[1], sec: s[2] }); if (t.length < 3) return t ? [] : top.map(i => NAME.get(i)).filter(Boolean).slice(0, 6).map(out);
  const hit = LOW.filter(x => x[0].startsWith(t) || x[0].replace(/-/g, '').startsWith(t.replace(/-/g, ''))).map(x => x[1]), rank = s => { const i = top.indexOf(s[0]); return i < 0 ? 99 : i; }; return hit.sort((a, b) => rank(a) - rank(b) || a[1].localeCompare(b[1], 'en')).slice(0, 7).map(out);
}
// Bramy, przez które idzie trasa: w każdym systemie wlot i wylot. to = system, do którego prowadzi brama, przy której ktoś zginął.
function camps(route, kills, now) {
  const at = new Map(route.map((id, i) => [id, i])), by = new Map();
  for (const k of kills) { const i = at.get(k.sys); if (i === undefined || !k.to || now - k.t > HOUR || (k.to !== route[i - 1] && k.to !== route[i + 1])) continue; const key = k.sys + '-' + k.to; if (!by.has(key)) by.set(key, []); by.get(key).push(k); }
  return [...by].map(([key, l]) => {
    l.sort((a, b) => b.t - a.t); const k0 = l[0], victims = new Set(l.map(k => k.victim || 'k' + k.id)).size, who = new Map(); for (const k of l) for (const c of new Set(k.by)) who.set(c, (who.get(c) || 0) + 1); const top = [...who].sort((a, b) => b[1] - a[1])[0];
    const last = now - k0.t, bomb = l.some(k => k.bomb), bubble = l.some(k => k.bubble), gang = Math.max(...l.map(k => k.pilots)), same = top && top[1] >= 2; const camp = (victims >= 2 && last < 45 * MIN && (same || bomb || bubble)) || (last < 15 * MIN && (bomb || bubble || gang >= 4));
    return { key, sys: k0.sys, to: k0.to, i: at.get(k0.sys), n: l.length, victims, last: k0.t, camp, bomb, bubble, gang, by: top ? top[0] : 0, kills: l.slice(0, 5).map(k => k.id) };
  }).sort((a, b) => a.i - b.i || b.last - a.last);
}
const gateKill = (k, to) => ({ id: k.id, t: k.t, sys: k.sys, loc: k.loc, to, victim: k.v[3], by: k.a.filter(a => a[3]).map(a => a[1] || a[0]), pilots: k.a.filter(a => a[3]).length, bomb: !!k.sb, bubble: k.a.some(a => BUBBLER.has(group(a[2]))) });

class GateCheck {
  // o: { scout, settings(), save(patch), notify(), alert(kind, text) }
  constructor(o) { Object.assign(this, o); this.kills = []; this.gates = this.scout.read('gates.json', {}); this.asked = new Map(); this.open = false; this.auto = false; this.prev = null; this.sys = null; this.routes = {}; this.key = ''; this.busy = false; this.error = ''; this.told = new Map(); this.seq = 0; this.scout.onGate = k => this.add(k); }
  changed() { clearTimeout(this.pushT); this.pushT = setTimeout(() => this.notify(), 60); }
  add(k) { if (!isGate(k.loc) || wspace(k.sys) || isStructure(k.v[2]) || this.kills.some(x => x.id === k.id)) return; const now = Date.now(); if (now - k.t > HOUR) return; this.kills = this.kills.filter(x => now - x.t < HOUR); const g = gateKill(k, this.gates[k.loc] || 0); this.kills.push(g); if (!g.to && this.near(k.sys)) this.where(k.loc); this.changed(); }
  near(sys) { return Object.values(this.routes).some(r => r && r.ids.includes(sys)); }
  // Dokąd prowadzi brama, wie ESI; pytamy tylko o bramy na trasie i zapamiętujemy na stałe
  where(loc) { if (this.asked.has(loc)) return this.asked.get(loc); const p = this.scout.esi.json(`${this.scout.esiBase}/universe/stargates/${loc}`, {}, true).then(g => { this.gates[loc] = g.destination.system_id; this.scout.write('gates.json', this.gates); for (const k of this.kills) if (k.loc === loc) k.to = this.gates[loc]; this.changed(); }).catch(() => this.asked.delete(loc)); this.asked.set(loc, p); return p; }
  tick() {
    const f = this.scout.followed(), sys = f && f.sys; if (sys && sys !== this.sys) { const from = this.sys; this.sys = sys; if (wspace(sys)) { if (this.auto) this.show(false); } else if (from && wspace(from) && this.settings().gateAuto) { this.show(true); this.auto = true; } this.changed(); }
    if (this.open) { this.plan(); this.listen(); }
  }
  show(on) { this.open = !!on; if (!on) this.auto = false; this.changed(); }
  plan(again) {
    const s = this.settings(), d = s.dest, from = this.sys, key = JSON.stringify([from, d, s.avoid]); if (!from || !d || wspace(from)) { this.routes = {}; this.key = ''; this.error = ''; return; } if (key === this.key && !again && !(this.error && Date.now() - this.at > 30e3)) return; this.key = key; this.at = Date.now(); const q = ++this.seq; this.busy = true; this.error = ''; this.changed();
    (async () => {
      const avoid = s.avoid.filter(i => i !== from && i !== d), short = from === d ? [from] : await this.route(from, d, 'Shorter', avoid); if (q !== this.seq) return; this.routes = { short: this.wrap(short, avoid) }; this.changed(); await this.learn(short);
      // Najbezpieczniejsza: high-sec, a potem obejście systemów, w których teraz ktoś stoi na bramie po drodze
      let safe = from === d ? short : await this.route(from, d, 'Safer', avoid), extra = [], best = safe; await this.learn(safe); for (let i = 0; i < 4; i++) { const bad = camps(safe, this.kills, Date.now()).filter(c => c.camp).map(c => c.sys).filter(x => x !== from && x !== d && !extra.includes(x)); if (!bad.length) break; extra.push(...bad); const r = await this.route(from, d, 'Safer', [...avoid, ...extra]).catch(() => null); if (!r) break; await this.learn(r); safe = r; if (this.count(r) < this.count(best)) best = r; }
      if (this.count(safe) <= this.count(best)) best = safe; if (q !== this.seq) return; this.routes.safe = { ...this.wrap(best, avoid), around: extra.filter(x => !best.includes(x)) };
    })().catch(e => { if (q === this.seq) { this.error = e.status === 404 ? 'No gate route between these systems' : 'Route: ' + e.message; } }).finally(() => { if (q === this.seq) { this.busy = false; this.changed(); } });
  }
  count(r) { return camps(r, this.kills, Date.now()).filter(c => c.camp).length; }
  wrap(ids, avoid) { return { ids, through: avoid.filter(a => ids.includes(a)) }; }
  route(a, b, preference, avoid) { return this.scout.esi.json(`${this.scout.esiBase}/route/${a}/${b}`, { method: 'POST', headers: { 'X-Compatibility-Date': '2025-12-16' }, body: JSON.stringify({ preference, ...(avoid.length ? { avoid_systems: avoid } : {}) }) }, true).then(r => { if (!Array.isArray(r.route) || !r.route.length) throw Object.assign(new Error('empty'), { status: 404 }); return r.route; }); }
  async learn(ids) { const s = new Set(ids); await Promise.all([...new Set(this.kills.filter(k => s.has(k.sys) && !k.to).map(k => k.loc))].map(l => this.where(l))); }
  current() { return this.routes[this.settings().gateMode] || this.routes.short || null; }
  // Nowy kamp na dalszej części wybranej trasy: jeden dźwięk na bramę
  listen() {
    const r = this.current(), now = Date.now(); if (!r || this.busy) return; for (const c of camps(r.ids, this.kills, now)) if (c.camp && now - (this.told.get(c.key) || 0) > HOUR) { this.told.set(c.key, now); this.alert('camp', `Camp in ${this.name(c.sys)}, ${this.name(c.to)} gate`) ; }
    // Świeży kamp na trasie bezpiecznej: szukamy obejścia od nowa, raz na kamp
    const s = this.routes.safe, fresh = s ? camps(s.ids, this.kills, now).filter(c => c.camp && now - (this.told.get('safe' + c.key) || 0) > HOUR) : []; if (fresh.length) { for (const c of fresh) this.told.set('safe' + c.key, now); this.plan(true); }
    if (Date.now() - (this.pushed || 0) > 15e3) { this.pushed = Date.now(); this.changed(); }
  }
  name(id) { const s = NAME.get(id); return s ? s[1] : String(id); }
  view(r) { if (!r) return null; const c = camps(r.ids, this.kills, Date.now()); return { jumps: r.ids.length - 1, through: r.through.map(i => this.name(i)), around: (r.around || []).map(i => this.name(i)), camps: c.filter(x => x.camp).length, ids: r.ids.map(i => ({ id: i, name: this.name(i), sec: sec(i), hot: c.some(x => x.sys === i && x.camp) ? 2 : c.some(x => x.sys === i) ? 1 : 0 })), list: c.map(x => ({ ...x, name: this.name(x.sys), gate: this.name(x.to), who: x.by ? this.scout.name(x.by) || '...' : '' })) }; }
  // Od kiedy widzimy kille: po starcie dogrywa się ostatnia godzina
  state() {
    const s = this.settings(), f = this.scout.followed(), o = i => ({ id: i, name: this.name(i), sec: sec(i) }), from = this.scout.feedFrom || 0; const out = { open: this.open, who: f ? f.name : '', from: this.sys ? { id: this.sys, name: wspace(this.sys) ? this.scout.sysName(this.sys) : this.name(this.sys), sec: sec(this.sys), wh: wspace(this.sys) } : null, dest: s.dest ? o(s.dest) : null, mode: s.gateMode, avoid: s.avoid.map(o), busy: this.busy, error: this.error, short: this.view(this.routes.short), safe: this.view(this.routes.safe), feed: !!this.scout.feed.on, covers: from ? Math.min(60, Math.round((Date.now() - from) / MIN)) : 0 };
    this.scout.flushNames(); return out;
  }
  link() { const s = this.settings(); if (!this.sys || !s.dest || wspace(this.sys)) return ''; const n = i => encodeURIComponent(this.name(i)); return `https://eve-gatecheck.space/eve/#${n(this.sys)}:${n(s.dest)}:${s.gateMode === 'safe' ? 'Safer' : 'Shorter'}${s.avoid.length ? ':' + s.avoid.map(n).join() : ''}`; }
}
module.exports = { GateCheck, camps, suggest, gateKill, HUBS };
