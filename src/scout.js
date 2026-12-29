'use strict';
// Łączy źródła: mapę (Wanderer), pozycje postaci, kille (zKillboard) i d-scan w jedną kartę systemu i raport chaina
const fs = require('fs'), path = require('path');
const { Lane, wait } = require('./net'), { Wanderer, chain, route, wayHome, LIFE } = require('./wanderer'), { parseSigs, compareSigs } = require('./sigs'), { ChatLog } = require('./chatlog');
const { slim, merge, profile, verdict, pvp, isStructure } = require('./intel'), { parseDscan, analyse, group, DICTOR, CAPITAL } = require('./dscan'), DATA = require('./evedata.json'), { fights, GAP } = require('./fights'), { assess } = require('./hunt'), { farm } = require('./farm'), apex = require('./apex'), { B } = require('./guard');
const HOUR = 3600e3, YEAR = 365 * 24 * HOUR, UA = { 'User-Agent': 'THOR EVE companion' }, wspace = id => id >= 31000000 && id < 32000000;
const CLASS = { '-1': 'Pochven', 7: 'High-sec', 8: 'Low-sec', 9: 'Null-sec', 12: 'Thera', 13: 'C13', 25: 'Pochven' }; const className = c => CLASS[c] || (c >= 14 && c <= 18 ? 'Drifter' : c ? 'C' + c : '');
const LETTER = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 12, H: 13, K: 14 };

// Rozmiar połączenia: z typu dziury, gdy go znamy, a inaczej ten ustawiony na mapie
const holeSize = (jump, size) => jump ? jump <= 5e6 ? 'S' : jump <= 62e6 ? 'M' : jump <= 410e6 ? 'L' : 'XL' : ['S', 'M', 'L', 'XL', 'XL'][size] || '';
class Scout {
  // o: { fetch, dir, settings(), chatDir(), localChars(), notify(), alert(kind, text) }
  constructor(o) {
    Object.assign(this, o); this.esiBase = B.esi; this.whoBase = process.env.OH_WHO || 'https://evewho.com'; this.zkBase = process.env.OH_ZKB || 'https://zkillboard.com'; this.feedBase = process.env.OH_R2Z2 || 'https://r2z2.zkillboard.com';
    this.zk = new Lane(o.fetch, 1100, UA); this.esi = new Lane(o.fetch, 60, { ...UA, 'X-Compatibility-Date': '2025-08-26', 'Content-Type': 'application/json' });
    this.who = new Lane(o.fetch, 1500, UA); this.corps = this.read('corps.json', {}); this.notes = this.read('notes.json', {}); this.apex = this.read('apex.json', { at: 0, list: [] }); this.past = new Map();
    this.chat = new ChatLog(); this.map = null; this.mapAt = 0; this.mapError = ''; this.client = null; this.chars = new Map(); this.own = new Set(); this.ownCorps = new Set();
    this.kills = new Map(); this.loading = new Map(); this.scans = new Map(); this.errors = new Map(); this.feed = { on: false, error: '', seen: 0 }; this.lookup = null; this.fresh = null; this.inTree = null; this.latest = []; this.seq = 0; this.wantNames = new Set(); this.seen = new Map(); this.guessed = { at: 0, v: null };
    this.names = this.read('names.json', {}); this.info = this.read('systems.json', {}); this.rang = new Map(); this.ways = new Map(); this.sigs = new Map(); this.visits = this.read('visits.json', {}); this.spotted = new Map(); this.sightings = []; for (const d of ['kills', 'scans', 'sigs']) fs.mkdirSync(path.join(this.dir, d), { recursive: true });
  }
  read(n, d) { try { return JSON.parse(fs.readFileSync(path.join(this.dir, n), 'utf8')); } catch { return d; } }
  write(n, v) { try { fs.writeFileSync(path.join(this.dir, n), JSON.stringify(v)); } catch (e) { console.error(e.message); } }
  changed() { clearTimeout(this.pushT); this.pushT = setTimeout(() => this.notify(), 150); }

  connect(cfg) { this.seq++; this.map = null; this.fresh = null; this.inTree = null; this.mapError = ''; this.mapAt = 0; this.noPos = false; for (const [k, c] of this.chars) { c.w = undefined; if (!c.mine) this.chars.delete(k); } this.client = cfg ? new Wanderer(this.fetch, cfg) : null; if (this.client) { this.pollMap(this.seq); this.pollChars(this.seq); } this.changed(); }
  async pollMap(seq) {
    while (seq === this.seq) {
      let next = 10000; const from = Date.now();
      try { const m = await this.client.map(); if (seq !== this.seq) return; this.map = m; this.mapAt = Date.now(); this.mapError = ''; this.spotNew(); this.guardWay(); this.fillChain(); }
      catch (e) { if (seq !== this.seq) return; this.mapError = e.status === 401 || e.status === 403 ? 'The map rejected the token. Check that it was created for this map.' : e.status === 404 ? 'Map not found. Check the address.' : 'Map: ' + e.message; next = e.status >= 400 && e.status < 500 ? 60000 : 20000; }
      this.changed(); await wait(Math.max(2000, next - (Date.now() - from))); // co 10 s licząc od początku pytania
    }
  }
  async pollChars(seq) {
    while (seq === this.seq) {
      let next = 10000;
      try {
        const l = await this.client.characters(); if (seq !== this.seq) return; this.noPos = l.length > 0 && l.every(c => c.sys === null);
        for (const c of l) {
          const id = c.id || c.name, p = this.char(id, c.name); p.corp = c.corp; p.online = c.online; p.ship = c.ship; p.onMap = true;
          // Local w logach gry jest natychmiastowy, mapa spóźnia się o kilka-kilkadziesiąt sekund. Nie cofaj postaci do starego systemu.
          if (c.sys && c.sys !== p.w) { const start = p.w === undefined; p.w = c.sys; if (!(p.logAt && (start || Date.now() - p.logAt < 60000))) this.move(p, c.sys, start ? 0 : Date.now(), 'map'); }
        }
      } catch (e) { if (seq !== this.seq) return; next = 30000; }
      this.changed(); await wait(next);
    }
  }
  // System, który właśnie doszedł do chaina na mapie, trafia na nakładkę zanim ktokolwiek skoczy
  spotNew() {
    const h = this.homeId(), ids = this.tree().map(n => n.id); if (!h || ids.length < 1) return; const old = this.inTree; this.inTree = { h, ids: new Set(ids) }; if (!old || old.h !== h) return;
    const add = ids.filter(i => !old.ids.has(i) && wspace(i)); if (!add.length || add.length > 3) return; // cała gałąź naraz to przebudowa mapy, nie nowy skan
    this.fresh = { id: add[add.length - 1], at: Date.now() }; this.changed();
  }
  // Nakładka: nowa dziura z mapy przez 10 minut albo do następnego skoku, poza tym system scouta. Wyszukiwanie w oknie jej nie rusza.
  over() { const c = this.followed(), f = this.fresh; if (f && Date.now() - f.at < 600e3 && !(c && c.at > f.at)) return { id: f.id, why: c && c.sys === f.id ? 'here' : 'new' }; return c && c.sys ? { id: c.sys, why: 'here' } : null; }
  char(id, name) { let p = this.chars.get(id); if (!p) this.chars.set(id, p = { id, name, sys: null, at: 0, src: '', mine: false, online: null }); if (name) p.name = name; return p; }
  move(p, sys, at, src) { const from = p.sys; p.src = src; if (from === sys) return; p.sys = sys; p.at = at; if (p.mine) this.visit(sys, at || Date.now()); this.system(sys, true).catch(() => {}); this.changed(); }

  async tick() {
    this.chat.tick(this.chatDir());
    for (const c of this.localChars()) if (/^\d+$/.test(c.id)) this.mine(c.id, c.name);
    for (const c of this.chat.chars.values()) { const p = this.mine(c.id, c.name); if (c.t > (p.logT || 0)) { p.logT = c.t; const id = await this.systemId(c.system).catch(() => null); if (id && p.logT === c.t) { p.logAt = Math.min(Date.now(), c.t); this.move(p, id, p.logAt, 'log'); } } }
    // Karta aktualnego systemu ładuje się pierwsza i głębiej
    const f = this.current(), o = this.over(); if (f && f !== this.focus) { this.focus = f; this.load(f, 3, true); this.changed(); }
    if (o && o.id !== this.overId) { this.overId = o.id; this.system(o.id, true).catch(() => {}); this.load(o.id, 3, true); this.changed(); }
    this.watch(); if (Date.now() - (this.spotAt || 0) > 4000) { this.spotAt = Date.now(); this.spotCorps(); } this.readApex(); for (const id of new Set([f, o && o.id])) if (id && this.kills.has(id)) this.profiles(id);
    if (Date.now() - (this.refreshed || 0) > 5 * 60e3) { this.refreshed = Date.now(); if (f) this.load(f, 3, true); this.fillChain(); }
  }
  mine(id, name) {
    const p = this.char(id, name); if (p.mine) return p; p.mine = true; this.own.add(id);
    this.esi.json(this.esiBase + '/characters/affiliation', { method: 'POST', body: JSON.stringify([+id]) }).then(r => { if (r[0]) { this.ownCorps.add(r[0].corporation_id); this.changed(); } }).catch(() => setTimeout(() => { p.mine = false; }, 60000)); return p;
  }
  followed() {
    const f = this.settings().follow; if (f !== 'auto' && this.chars.has(f)) return this.chars.get(f);
    return [...this.chars.values()].filter(c => c.mine && c.sys).sort((a, b) => b.at - a.at)[0] || null;
  }
  current() { const c = this.followed(); return this.lookup || (c && c.sys) || null; }
  // System oglądany w zakładce Chain, niezależny od karty w zakładce Scout
  peekAt(id) { this.peek = id | 0; if (this.peek) this.load(this.peek, 3, true); this.changed(); }
  async look(name) { if (typeof name === 'string' && /^\s*[A-Za-z]\d{3}\s*$/.test(name)) { if (!this.hole(name)) throw new Error('No wormhole type with that code'); this.holeAsked = name; this.changed(); return true; } this.holeAsked = ''; if (!name) { this.lookup = null; this.changed(); return true; } const id = typeof name === 'number' ? name : await this.systemId(String(name).trim()); if (!id) throw new Error('No system with that name'); this.lookup = id; this.changed(); return true; }

  // Systemy: mapa zna klasę, efekt i statici; bez niej klasę daje nazwa konstelacji z ESI
  async systemId(name) {
    const n = name.toLowerCase(), hit = Object.values(this.info).find(s => s.name.toLowerCase() === n) || (this.map && this.map.systems.find(s => s.name.toLowerCase() === n)); if (hit) return hit.id;
    const r = await this.esi.json(this.esiBase + '/universe/ids', { method: 'POST', body: JSON.stringify([name]) }, true); const s = (r.systems || [])[0]; if (!s) return null; await this.system(s.id, true).catch(() => {}); return s.id;
  }
  system(id, first) {
    const have = this.info[id]; if (have && (have.full || !this.client || Date.now() - (have.tried || 0) < HOUR)) return Promise.resolve(have);
    const key = 'sys' + id; if (this.loading.has(key)) return this.loading.get(key);
    const job = (async () => {
      let r = null;
      if (this.client) try { const s = await this.client.info(id, first); if (s.id === id) r = { ...s, full: true }; } catch { /* starszy serwer: zostaje ESI */ }
      if (!r && have) { have.tried = Date.now(); return have; }
      if (!r) { const s = await this.esi.json(`${this.esiBase}/universe/systems/${id}`, {}, first); let cls = 0; if (wspace(id)) { const c = await this.esi.json(`${this.esiBase}/universe/constellations/${s.constellation_id}`, {}, first); cls = LETTER[c.name[0]] || 0; } else { const x = Math.round(s.security_status * 10) / 10; cls = x >= .5 ? 7 : s.security_status > 0 ? 8 : 9; } r = { id, name: s.name, cls, title: '', effect: '', statics: [], region: '', sec: s.security_status, full: false, tried: Date.now() }; }
      this.info[id] = r; this.write('systems.json', this.info); this.changed(); return r;
    })().finally(() => this.loading.delete(key));
    this.loading.set(key, job); return job;
  }

  store(id) { let k = this.kills.get(id); if (!k) { k = this.read(`kills/${id}.json`, null) || { at: 0, pages: 0, end: false, list: [] }; k.list = merge(k.list, this.latest.filter(x => x.sys === id)); this.kills.set(id, k); } return k; }
  // zKillboard trzyma odpowiedź w cache przez godzinę, częstsze pytanie nic by nie dało
  load(id, pages, first) {
    const key = 'k' + id, run = this.loading.get(key); if (run) return run.pages >= pages ? run : (run.then(() => this.load(id, pages, first)), run);
    const k = this.store(id), stale = Date.now() - k.at > HOUR, from = stale ? 1 : k.pages + 1; if (!stale && (k.end || k.pages >= pages)) return Promise.resolve();
    const job = (async () => {
      try {
        for (let p = from; p <= pages; p++) {
          const r = await this.zk.json(`${this.zkBase}/api/kills/systemID/${id}/${p > 1 ? `page/${p}/` : ''}`, {}, first); if (!Array.isArray(r)) throw new Error('zkillboard.com sent an unexpected answer');
          const got = r.map(slim).filter(Boolean), old = k.list.length && got.some(x => k.list.some(y => y.id === x.id)); k.list = merge(k.list, got).filter(x => Date.now() - x.t < YEAR);
          if (p === 1) k.at = Date.now(); if (!old || p > k.pages) k.pages = Math.max(k.pages, p); if (r.length < 100) k.end = true; this.errors.delete(id); this.write(`kills/${id}.json`, k); this.changed();
          if (k.end || (k.list.length && Date.now() - k.list[k.list.length - 1].t > 180 * 24 * HOUR)) break;
        }
      } catch (e) { this.errors.set(id, 'Kills: ' + e.message); this.changed(); }
    })().finally(() => { this.loading.delete(key); this.changed(); });
    job.pages = pages; this.loading.set(key, job); return job;
  }
  homeId() { const n = (this.settings().home || '').trim().toLowerCase(); if (!n) return null; const s = (this.map && this.map.systems.find(x => x.name.toLowerCase() === n)) || Object.values(this.info).find(x => x.name.toLowerCase() === n); if (s) return s.id; if (this.homeAsked !== n) { this.homeAsked = n; this.systemId(n).then(() => { this.fillChain(); this.changed(); }).catch(() => { this.homeAsked = ''; }); } return null; }
  tree() { const h = this.homeId(); return h && this.map ? chain(this.map, h) : []; }
  async fillChain() {
    if (this.filling) return; this.filling = true;
    try { const t = this.tree(), l = t.length || this.settings().home || !this.map ? t : this.map.systems.filter(s => wspace(s.id)).slice(0, 15); // bez domku czytamy mapę, żeby móc go zaproponować
      for (const n of l) { const s = await this.system(n.id).catch(() => null); if (s && s.cls !== 7) await this.load(n.id, 1); } } finally { this.filling = false; } // high-sec ma tysiące obcych killi, pomijamy
  }

  // Kille na żywo: publiczny strumień R2Z2 z zKillboard. Zasady serwisu: po 404 czekaj co najmniej 6 s.
  async live() {
    let seq = 0, fails = 0, miss = 0;
    for (;;) {
      if (!this.settings().killFeed) { this.feed.on = false; seq = 0; await wait(3000); continue; }
      try {
        const get = async p => { const r = await this.fetch(this.feedBase + '/ephemeral/' + p, { headers: UA, signal: AbortSignal.timeout(20000) }); if (r.status === 404) return null; if (!r.ok) throw Object.assign(new Error('zKillboard live feed returned ' + r.status), { status: r.status }); return r.json(); };
        if (!seq) { const s = await get('sequence.json'); if (!s) throw new Error('zKillboard live feed is unavailable'); seq = s.sequence; this.feedFrom = Date.now(); this.back(get, seq); }
        const k = await get(seq + '.json'); if (!this.feed.on) this.changed(); this.feed.on = true; this.feed.error = ''; fails = 0;
        if (k) { miss = 0; this.feed.seen++; this.onKill(slim(k)); seq++; await wait(120); }
        else { await wait(process.env.OH_FAST ? 300 : 7000); if (++miss % 10 === 0) { const s = await get('sequence.json'); if (s && s.sequence > seq) seq = s.sequence; } } // brakujący plik nie może zatrzymać strumienia
      } catch (e) { fails++; this.feed.on = false; this.feed.error = e.message; if (fails > 3) seq = 0; this.changed(); await wait(e.status === 403 || e.status === 429 ? HOUR : Math.min(300, 10 * 2 ** fails) * 1000); }
    }
  }
  // Historia systemu bywa sprzed godziny (cache), więc w tle dogrywamy ostatnią godzinę, od najnowszych
  async back(get, head) {
    if (this.backing) return; this.backing = true;
    try { for (let i = head - 1; i > Math.max(0, head - 1500) && this.settings().killFeed; i--) { const k = await get(i + '.json'); if (k) { this.onKill(slim(k), true); const up = (k.uploaded_at || 0) * 1000; if (up) { this.feedFrom = up; if (Date.now() - up > 65 * 60e3) break; } else if (head - i > 400) break; } await wait(120); } } catch { /* strumień na żywo zgłosi błąd sam */ } finally { this.backing = false; }
  }
  onKill(k, old) {
    if (!k || k.npc) return; if (this.onGate) this.onGate(k); if (wspace(k.sys) && Date.now() - k.t < 3 * HOUR) { this.latest = this.latest.filter(x => Date.now() - x.t < 3 * HOUR); this.latest.push(k); } const own = [...this.chars.values()].filter(c => c.sys === k.sys && (c.mine || c === this.followed())), near = own.length > 0;
    if (!near && k.sys !== this.current() && k.sys !== this.peek && !this.kills.has(k.sys) && k.sys !== this.overId && !this.tree().some(n => n.id === k.sys)) return;
    const hush = this.settings().alerts.kill; const s = this.store(k.sys), known = s.list.some(x => x.id === k.id); s.list = merge(s.list, [k]); this.write(`kills/${k.sys}.json`, s); this.changed(); if (known) return;
    if ((near || k.sys === this.overId) && !old && Date.now() - k.t < HOUR) this.nameAll([k.v[2]]).then(() => { if (hush) this.rang.set(k.sys, Date.now()); this.alert('kill', `Kill in ${this.sysName(k.sys)}: ${this.type(k.v[2])}, ${k.a.filter(a => a[3]).length} attackers`); });
  }

  // Walki w całym chainie. High-sec pomijamy: obce kille lecą tam bez przerwy.
  battles() {
    const now = Date.now(), list = this.tree(), out = [];
    for (const n of list) { const i = this.info[n.id]; if (!wspace(n.id) && (!i || i.cls === 7)) continue; for (const f of fights(this.store(n.id).list, now, { own: this.ownCorps })) out.push({ f, n, list }); }
    return out;
  }
  // Jeden ping na walkę. Następny dźwięk dopiero wtedy, gdy walka urośnie (gank, mała, duża); reszta tylko odświeża liczby.
  watch() {
    const now = Date.now();
    for (const { f } of this.battles()) {
      if (now - f.last > 600e3) continue; let e = this.seen.get(f.sys); if (!e || f.start > e.last + GAP) this.seen.set(f.sys, e = { rank: 0, n: f.n, chg: now, wait: now, at: 0 });
      if (f.n !== e.n) { e.n = f.n; e.chg = now; } e.last = f.last; if (f.rank <= e.rank) { e.wait = now; continue; }
      if (now - e.chg < 3000 && now - e.wait < 15000) continue; // kille jednej walki przychodzą seriami, czekamy na komplet
      const quiet = !e.rank && now - (this.rang.get(f.sys) || 0) < 20e3; e.rank = f.rank; e.at = now; // w systemie scouta przed chwilą zadzwonił już alert o killu
      this.nameAll(f.sides.flatMap(s => s.who.slice(0, 3).map(w => w.id > 0 ? w.id : w.corp))).finally(() => { const v = this.fightList().find(x => x.sys === f.sys); if (v) this.alert(quiet ? 'fightQuiet' : 'fight', `${v.label} in ${v.name}, ${v.jumps ? v.jumps + (v.jumps > 1 ? ' jumps' : ' jump') + ' from home' : 'your home'}: ${v.sides.map(s => `${s.name} ${s.n}`).join(' v ')}`); this.changed(); });
    }
  }
  fightList() {
    const now = Date.now(), LABEL = { gank: 'Gank', small: 'Small fight', big: 'Big fight', structure: 'Structure attack' };
    return this.battles().map(({ f, n, list }) => {
      const b = this.base(n.id), e = this.seen.get(f.sys), at = e && e.last >= f.start && f.last >= e.last - GAP ? e.at : 0, nm = w => w.id < 0 ? this.name(w.corp) || 'NPC corp' : this.name(w.id) || '...';
      return { key: f.sys + '-' + f.start, sys: f.sys, name: b.name, cls: b.cls, custom: b.custom || b.tag, jumps: n.depth, way: route(list, n.id).reverse().map(x => ({ name: this.sysName(x.id), cls: className((this.info[x.id] || {}).cls) })), start: f.start, last: f.last, live: now - f.last < 600e3, pinged: at, size: f.size, rank: f.rank, label: LABEL[f.size], n: f.n, isk: f.isk, pilots: f.pilots,
        sides: f.sides.map(s => ({ n: s.n, lost: s.lost, isk: s.isk, own: s.own, name: s.who.length ? nm(s.who[0]) + (s.who.length > 1 ? ` +${s.who.length - 1}` : '') : '?', who: s.who.slice(0, 8).map(w => ({ kind: w.id < 0 ? 'corp' : w.kind, id: w.id < 0 ? w.corp : w.id, name: nm(w), n: w.n, own: w.own })), ships: s.ships.slice(0, 14).map(x => ({ ...x, name: this.type(x.type) })) })),
        kills: f.kills.slice(0, 12).map(k => ({ id: k.id, t: k.t, val: k.val, type: k.ship, ship: this.type(k.ship), corp: this.name(k.corp), corpId: k.corp })) };
    }).sort((a, b) => b.live - a.live || (a.live ? b.rank - a.rank : 0) || b.last - a.last).slice(0, 8);
  }
  // Wanderer nie oznacza domku w API, więc zgadujemy z opisu systemu na mapie i z aktywności własnego corpa. Wybór zawsze potwierdza gracz.
  guessHome() {
    if (this.settings().home || !this.map) return null; const g = this.guessed; if (Date.now() - g.at < 5000) return g.v; g.at = Date.now(); g.v = null;
    const l = this.map.systems.filter(s => wspace(s.id)).map(s => { const mark = /(^|[^\p{L}])(home|domek|dom|baza)(?![\p{L}])/iu.test(s.text || '') || s.status === 8 || s.status === 1, // opis API Wanderera podaje home = 8, jego interfejs zapisuje 1
         r = this.kills.has(s.id) ? this.judge(s.id).p.residents.find(x => this.ownCorps.has(x.corp) && !x.left) : null; return { id: s.id, name: this.sysName(s.id), score: (mark ? 4 : 0) + (r ? { high: 3, medium: 2, low: 0 }[r.level] || 0 : 0), why: [mark && 'marked as home on the map', r && 'your corp is active there'].filter(Boolean).join(', ') }; }).filter(x => x.score > 1).sort((a, b) => b.score - a.score);
    if (l.length && (l.length === 1 || l[0].score > l[1].score)) g.v = l[0]; return g.v;
  }

  // Droga do domku: ostrzeżenie, gdy dziura na trasie dożywa swoich dni, ma krytyczną masę albo zniknęła z mapy
  guardWay() {
    const h = this.homeId(); if (!h || !this.map) return;
    for (const c of this.chars.values()) {
      if (!c.mine || !c.sys || c.online === false) { this.ways.delete(c.id); continue; } const o = this.ways.get(c.id) || { told: 0, miss: 0 }, w = c.sys === h ? null : wayHome(this.map, h, c.sys), n = { sys: c.sys, told: o.sys === c.sys ? o.told : 0, miss: 0, had: false, state: null };
      if (w) { n.had = true; if (w.level) n.state = { level: w.detour ? 1 : w.level, lost: false, detour: w.detour, bad: w.bad.filter(b => b.level === w.level) }; } else if (c.sys !== h && o.sys === c.sys && o.had) { n.had = true; n.miss = o.miss + 1; if (n.miss >= 2) n.state = { level: 3, lost: true, detour: 0, bad: [] }; } // jedno puste czytanie mapy to jeszcze nie alarm
      this.ways.set(c.id, n); if (!n.state) { if (w) n.told = 0; continue; } if (n.state.level > n.told) { n.told = n.state.level; this.alert('cut', `${c.name}: ${this.wayText(n.state)}`); }
    }
  }
  wayText(s) { if (s.lost) return 'way home is gone from the map'; const b = s.bad[0]; return `${this.sysName(b.from)} › ${this.sysName(b.to)} ${[b.mass && 'critical mass', b.life && 'closes in ' + b.life].filter(Boolean).join(', ')}${s.detour ? `, safe way ${s.detour} jumps` : ', no other way home'}`; }
  wayWarn() { return [...this.chars.values()].map(c => { const w = this.ways.get(c.id); return c.mine && w && w.sys === c.sys && w.state ? { who: c.name, level: w.state.level, text: this.wayText(w.state), short: w.state.lost ? 'Way home gone from the map' : `${this.sysName(w.state.bad[0].from)} › ${this.sysName(w.state.bad[0].to)} ${[w.state.bad[0].mass && 'CRIT', w.state.bad[0].life && 'EOL ' + w.state.bad[0].life].filter(Boolean).join(', ')}${w.state.detour ? `, safe way ${w.state.detour} j` : ''}` } : null; }).filter(Boolean).sort((a, b) => b.level - a.level); }

  // Obserwowane corpy i sojusze: mieszkają w chainie albo pokazały się w nim na killu z ostatniej godziny
  async addWatch(name) { const n = String(name || '').trim(); if (n.length < 2) throw new Error('Type a corp or alliance name'); const r = await this.esi.json(this.esiBase + '/universe/ids', { method: 'POST', body: JSON.stringify([n]) }, true), a = (r.alliances || [])[0], c = (r.corporations || [])[0], x = a || c; if (!x) throw new Error('No corp or alliance with that exact name'); this.names[x.id] = x.name; return { id: x.id, name: x.name, kind: a ? 'alliance' : 'corp', foe: true }; }
  spotCorps() {
    const l = this.settings().watch || [], now = Date.now(); this.sightings = this.sightings.filter(s => l.some(w => w.id === s.id) && now - s.at < 600e3); if (!l.length) return;
    for (const n of this.tree()) { const i = this.info[n.id]; if (!wspace(n.id) && (!i || i.cls === 7)) continue; const { p, k } = this.judge(n.id);
      for (const w of l) {
        const is = x => x[0] === w.id || x[1] === w.id, hit = k.list.find(x => now - x.t < HOUR && (is(x.v) || x.a.some(is))), res = p.residents.find(x => !x.left && x.level !== 'low' && (x.corp === w.id || x.alliance === w.id)), key = `${w.id}-${n.id}`, o = this.spotted.get(key) || { live: 0, seen: 0 };
        const news = hit && hit.t > o.seen + HOUR ? 'active' : res && !hit && !o.live ? 'lives' : ''; if (hit) o.seen = Math.max(o.seen, hit.t); if (res) o.live = now; this.spotted.set(key, o); if (!news) continue;
        const s = { id: w.id, name: w.name, foe: w.foe, sys: n.id, sysName: this.sysName(n.id), cls: className((this.info[n.id] || {}).cls), jumps: n.depth, how: news, at: now, t: hit ? hit.t : 0 }; this.sightings = [s, ...this.sightings.filter(x => !(x.id === s.id && x.sys === s.sys))].slice(0, 6);
        this.alert('watch', `${w.name} ${news === 'active' ? 'active in' : 'lives in'} ${s.sysName}, ${n.depth} j from home`); this.changed();
      } }
    for (const key of this.spotted.keys()) if (!this.tree().some(n => key.endsWith('-' + n.id))) this.spotted.delete(key); // system odpadł z chaina, po powrocie znów da znać
  }

  // Własne wizyty: przerwa ponad 6 h liczy się jako nowa
  visit(sys, at) { if (!wspace(sys) || sys === this.homeId()) return; const v = this.visits[sys], N = 6 * HOUR; if (v && at - v.last < N) v.last = Math.max(v.last, at); else this.visits[sys] = { last: at, n: (v ? v.n : 0) + 1, prev: v ? v.last : 0 }; this.write('visits.json', this.visits); }
  before(id) {
    if (!wspace(id) || id === this.homeId()) return null; const v = this.visits[id], from = Date.now() - 6 * HOUR, s = this.history(id).find(x => x.at < from), at = Math.max(v ? (v.last < from ? v.last : v.prev) : 0, s ? s.at : 0); if (!at) return null;
    const n = new Map(); for (const x of (s && s.types) || []) n.set(x, (n.get(x) || 0) + 1); return { at, n: v ? v.n - (v.last < from ? 0 : 1) : 0, what: s ? [...n].map(([t, k]) => (k > 1 ? k + '× ' : '') + t).join(', ') || (s.structures.length ? `${s.structures.length} structure${s.structures.length > 1 ? 's' : ''}` : '') : '' };
  }

  // Sygnatury: tylko odczyt schowka i mapy, tylko po kliknięciu
  async pasteSigs(text) {
    const list = parseSigs(text); if (!list) throw new Error('No signature list in the clipboard'); const c = this.followed(), id = c && c.sys; if (!id) throw new Error('No scout position, cannot tell the system');
    const f = `sigs/${id}.json`, had = this.read(f, null), same = had && had.list.length === list.length && had.list.every((s, i) => s.id === list[i].id && s.kind === list[i].kind), prev = had && (same ? had.prev : had.list); let on = null, err = ''; if (this.client) try { on = (await this.client.signatures()).filter(s => s.sys === id); } catch (e) { err = e.status === 404 ? 'this map server does not share signatures' : e.message; }
    const old = prev && prev.filter(s => !s.anom), r = compareSigs(list, old, on); const keep = list.map(s => { const x = r.rows.find(y => y.id === s.id); return x ? { ...s, kind: x.kind, name: x.name } : s; }); this.write(f, { at: Date.now(), list: keep, prev: prev || null }); if (this.lists) this.lists.delete(id); this.sigs.set(id, { at: Date.now(), since: had ? (same ? had.since || 0 : had.at) : 0, mapError: err, ...r }); this.changed();
    const n = r.rows.filter(s => s.isNew).length, m = r.rows.filter(s => s.noMap).length; return `${this.sysName(id)}: ${[r.first ? `${r.rows.length} sigs saved` : `${n} new, ${r.gone.length} gone`, r.map ? `${m} not on map` : err ? 'map not read' : '', list.some(s => s.anom) && `combat sites: ${list.filter(s => s.anom && s.kind === 'combat').length}`].filter(Boolean).join(', ')}`;
  }
  sigView(id) { const s = this.sigs.get(id); return s ? { ...s, rows: s.rows.map(x => ({ ...x, toName: x.to ? this.sysName(x.to) : '' })), stale: s.stale.map(x => ({ ...x, toName: x.to ? this.sysName(x.to) : '' })) } : null; }

  // Jedna linijka na czat. Link do skanu tylko wtedy, gdy skan był już wysłany kliknięciem.
  report(id) {
    const at = id || (this.over() || {}).id || this.current(); if (!at) throw new Error('No system to report yet'); const c = this.card(at), r = c.residents.find(x => !x.left && !x.own), i = r && r.info, n = c.route.length - 1, out = [`${c.name} ${c.cls}${c.effect ? ' ' + c.effect : ''}`]; if (n > 0) out.push(`${n}j from home`);
    if (r) out.push(`${i && i.ticker ? `[${i.ticker}] ` : ''}${r.name}${{ high: ' active now', low: ' usually asleep now' }[c.rhythm.now] || ' lives here'}`); else if (c.wspace && c.at) out.push('no clear residents');
    if (c.hot.length) out.push(`${c.hot.length} kill${c.hot.length > 1 ? 's' : ''} in 2h`); if (['high', 'medium', 'low'].includes(c.pvp.level)) out.push('PvP ' + c.pvp.level);
    const s = c.scan && Date.now() - c.scan.at < HOUR ? c.scan : null; if (s) { const l = s.ships.filter(x => x.combat).slice(0, 4).map(x => `${x.n}x ${x.type}`); if (l.length) out.push(l.join(' ')); if (s.link) out.push('dscan: ' + s.link); } return out.join(', ');
  }
  hole(code) { const k = String(code || '').trim().toUpperCase(), h = DATA.holes[k]; if (!h) return null; if (k === 'K162') return { code: k, exit: true }; const jump = h[3]; return { code: k, to: className(h[0]), life: h[1], total: h[2], jump, fits: jump <= 5e6 ? 'frigates and destroyers' : jump <= 62e6 ? 'up to battlecruisers' : jump <= 410e6 ? 'up to battleships' : jump <= 1e9 ? 'up to freighters' : 'capitals too' }; }

  // EVE Apex odświeża listę co kilka godzin, więc pytamy raz na 4 godziny
  readApex() {
    if (this.apexBusy || Date.now() - this.apex.at < 4 * HOUR || Date.now() < (this.apexNext || 0)) return; this.apexBusy = true;
    apex.evictions(this.fetch, UA).then(list => { this.apex = { at: Date.now(), list }; this.write('apex.json', this.apex); this.changed(); }, e => { this.apexNext = Date.now() + 15 * 60e3; console.error(e.message); }).finally(() => { this.apexBusy = false; });
  }
  // Jedna walka z obu źródeł liczy się raz: EVE Apex ma pierwszeństwo, starsze niż 30 dni bierzemy z killi
  evicted(id, p) { const a = this.apex.list.filter(e => e.sys === id), mine = p.evictions.filter(e => !a.some(x => e.start < x.end + 3 * 24 * HOUR && e.end > x.start - 3 * 24 * HOUR)).map(e => ({ ...e, lost: e.lost.map(c => ({ corp: this.name(c) || '...' })), by: e.by.map(c => ({ corp: this.name(c) || '...' })), src: 'zKillboard' })); return [...a, ...mine].sort((x, y) => y.end - x.end).slice(0, 4); }
  profiles(id) { const { p } = this.judge(id); for (const r of p.residents.filter(r => !this.ownCorps.has(r.corp)).slice(0, 3)) this.corp(r.corp); }
  corp(id) {
    const have = this.corps[id], key = 'corp' + id; if (this.loading.has(key) || (have && Date.now() - have.at < (have.part ? HOUR : 24 * HOUR))) return;
    const month = Date.now() - 30 * 24 * HOUR, day = s => Date.parse(String(s).replace(/\//g, '-').replace(' ', 'T') + 'Z');
    const job = (async () => {
      const c = await this.esi.json(`${this.esiBase}/corporations/${id}`), h = await this.esi.json(`${this.esiBase}/corporations/${id}/alliancehistory`).catch(() => []), r = { at: Date.now(), part: true, n: c.member_count, ticker: c.ticker, alliance: c.alliance_id || 0, since: h[0] ? Date.parse(h[0].start_date) : 0, founded: Date.parse(c.date_founded) || 0 }; this.corps[id] = r; this.changed();
      const get = async (what, k) => { const x = await this.who.json(`${this.whoBase}/api/${what}/${id}`); if (!Array.isArray(x.characters)) throw new Error('evewho.com sent an unexpected answer'); return x.characters.filter(y => y[k] && day(y[k]) > month).length; };
      r.joined = await get('corpjoined', 'start_date'); r.left = await get('corpdeparted', 'end_date'); r.part = false;
    })().catch(e => { if (!this.corps[id]) this.corps[id] = { at: Date.now(), part: true }; console.error(e.message); }).finally(() => { this.loading.delete(key); this.write('corps.json', this.corps); this.changed(); });
    this.loading.set(key, job);
  }
  note(id, text) { const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 300); if (t) this.notes[id] = { text: t, at: Date.now() }; else delete this.notes[id]; this.write('notes.json', this.notes); this.changed(); }
  history(id) { if (!this.past.has(id)) this.past.set(id, this.read(`scans/${id}.json`, [])); return this.past.get(id); }
  remember(id, s) {
    const h = this.history(id), r = s.result, e = { at: s.at, ships: r.ships.map(x => [x.type, x.n, x.id]), probes: r.probes, bubbles: r.bubbles, structures: r.structures.map(x => x.name || x.type), types: r.structures.map(x => x.type), link: s.link || '' }; const i = h.findIndex(x => x.at === s.at); if (i >= 0) h[i] = e; else h.unshift(e); h.length = Math.min(h.length, 30); this.write(`scans/${id}.json`, h);
  }
  async clip(text) {
    const rows = parseDscan(text); if (!rows) return null; const guess = (rows.map(r => r.name.match(/\bJ\d{6}\b/)).filter(Boolean).map(m => m[0]).reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map())); const best = [...guess].sort((a, b) => b[1] - a[1])[0];
    const c = this.followed(); let id = c && c.sys; if (best) id = await this.systemId(best[0]).catch(() => null) || id; if (!id) return null;
    const same = this.scans.get(id); if (same && same.raw === text.trim()) return same;
    const old = this.scans.get(id), prev = old && Date.now() - old.at < 30 * 60e3 ? old.rows : null, result = analyse(rows, prev), s = { id, rows, at: Date.now(), result, raw: text.trim() }; this.scans.set(id, s); this.remember(id, s); this.changed();
    if (result.alarm.length) this.alert('dscan', 'New on d-scan: ' + [...new Set(result.alarm.map(f => f.type))].slice(0, 3).join(', '));
    return s;
  }

  // Przycisk Paste: skan ze schowka idzie na dscan.info. Tylko po kliknięciu, bo link otworzy każdy, kto go dostanie.
  async paste(text) {
    const t = String(text || '').trim(); if (/^https:\/\/dscan\.info\/v\/\w+$/.test(t)) return t; // drugie kliknięcie: link już jest w schowku
    if (!parseDscan(t)) throw new Error('No d-scan in the clipboard'); return this.share(await this.clip(t) || (this.loose && this.loose.raw === t ? this.loose : this.loose = { raw: t }));
  }
  async share(s) {
    if (s.link) return s.link; if (s.job) return s.job;
    s.shareError = ''; s.job = (async () => {
      const r = await this.fetch(B.dscan + '/?_=' + Math.floor(Date.now() / 1000), { share: true, method: 'POST', headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' }, body: new URLSearchParams({ paste: s.raw }).toString(), signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error('dscan.info returned ' + r.status); const m = /^OK;([0-9a-zA-Z]{4,40})\s*$/.exec(await r.text()); if (!m) throw new Error('dscan.info did not accept the scan'); s.link = 'https://dscan.info/v/' + m[1]; if (s.id) this.remember(s.id, s); return s.link;
    })(); this.changed();
    try { return await s.job; } catch (e) { s.shareError = e.message; throw e; } finally { s.job = null; this.changed(); }
  }
  type(id) { return (DATA.types[id] && DATA.types[id][0]) || this.name(id) || 'Unknown ship'; }
  name(id) { if (!id) return ''; if (DATA.types[id]) return DATA.types[id][0]; if (this.names[id]) return this.names[id]; this.wantNames.add(id); return ''; }
  sysName(id) { const m = this.map && this.map.systems.find(s => s.id === id); return (this.info[id] && this.info[id].name) || (m && m.name) || String(id); }
  async nameAll(ids) {
    const l = [...new Set(ids)].filter(i => i && !DATA.types[i] && !this.names[i]); for (let i = 0; i < l.length; i += 900) {
      const part = l.slice(i, i + 900); let r; try { r = await this.esi.json(this.esiBase + '/universe/names', { method: 'POST', body: JSON.stringify(part) }, true); } catch (e) { if (e.status !== 404 || part.length === 1) { if (e.status === 404) this.names[part[0]] = '#' + part[0]; continue; } const h = part.length >> 1; await this.nameAll(part.slice(0, h)); await this.nameAll(part.slice(h)); continue; }
      for (const n of r) this.names[n.id] = n.name; this.write('names.json', this.names); }
  }
  flushNames() { if (!this.wantNames.size || this.naming) return; this.naming = true; const l = [...this.wantNames]; this.wantNames.clear(); this.nameAll(l).then(() => { this.naming = false; this.changed(); }, () => { this.naming = false; }); }

  holes(list) { return list.map(code => ({ code, to: '', ...this.hole(code) })); }
  via(c) { return c && { hole: c.hole && c.hole !== 'K162' ? c.hole : '', mass: c.mass, eol: !!LIFE[c.time], life: LIFE[c.time] || '', frigate: c.size === 0, gate: c.type === 1, time: c.time === 1 ? 2 : c.time === 2 ? 1 : 0, size: c.type === 1 ? '' : holeSize((this.hole(c.hole) || {}).jump, c.size) }; }
  base(id) { const s = this.info[id] || {}, m = this.map && this.map.systems.find(x => x.id === id); return { id, name: this.sysName(id), custom: m ? m.custom : '', tag: m ? m.tag : '', cls: className(s.cls), effect: s.effect || '', statics: this.holes(s.statics || []), shattered: !!s.shattered, full: !!s.full, here: [...this.chars.values()].filter(c => c.sys === id && c.online !== false).map(c => ({ name: c.name, mine: !!c.mine, me: c === this.followed() })) }; }
  // Statiki dziury, w której jest scout, i domku: najczęściej właśnie je się roluje
  statics() { const f = this.followed(), h = this.homeId(), out = []; for (const id of new Set([f && f.sys, h])) if (id && this.info[id]) for (const s of this.holes(this.info[id].statics || [])) if (s.jump && !out.some(x => x.code === s.code)) out.push({ code: s.code, to: s.to, in: this.sysName(id) }); return out.slice(0, 5); }
  hunt() {
    if (!this.map) return { from: null, rows: [], rest: [] }; const f = this.followed(), h = this.homeId(), on = this.map.systems, at = f && on.some(s => s.id === f.sys) ? f.sys : h; if (!at || !on.some(s => s.id === at)) return { from: null, rows: [], rest: [] };
    const list = chain(this.map, at), rows = [], rest = []; for (const n of list) {
      if (n.id === h || !wspace(n.id)) continue; const b = this.base(n.id), { p, k, sc, f: q } = this.judge(n.id), way = route(list, n.id).reverse(), mine = p.residents.some(x => this.ownCorps.has(x.corp) && !x.left); if (mine) continue; if (q.level === 'loading') { rest.push({ id: n.id, name: b.name, cls: b.cls, why: 'loading' }); continue; }
      const a = assess({ p, f: q, kills: k.list, way: way.slice(1).map(x => ({ mass: x.via.mass, eol: x.via.time === 1 || x.via.time === 2 })), own: this.ownCorps, scan: sc && sc.result, scanAge: sc ? Date.now() - sc.at : Infinity, crew: this.own.size || 3, now: Date.now() }); if (a.level === 'skip') { rest.push({ id: n.id, name: b.name, cls: b.cls, why: a.at }); continue; }
      const r = p.residents.find(x => !x.left); rows.push({ ...a, id: n.id, name: b.name, cls: b.cls, custom: b.custom, jumps: n.depth, way: way.map(x => ({ name: this.sysName(x.id), cls: className((this.info[x.id] || {}).cls), via: this.via(x.via) })), who: r ? { id: r.corp, name: (r.alliance && this.name(r.alliance)) || this.name(r.corp) || '...', more: p.residents.filter(x => !x.left).length - 1 } : null, rhythm: p.rhythm, ships: p.fleet.ships.slice(0, 5).map(s => ({ ...s, name: this.type(s.type) })), last: p.last });
    }
    return { from: { name: this.sysName(at), who: f && f.sys === at ? f.name : '' }, rows: rows.sort((a, b) => b.score - a.score || a.jumps - b.jumps), rest };
  }
  // Ostatnia lista ze skanera; po restarcie czytana z dysku
  scanned(id) { if (!this.lists) this.lists = new Map(); if (!this.lists.has(id)) this.lists.set(id, this.read(`sigs/${id}.json`, null)); return this.lists.get(id); }
  pve(id, tree) {
    const s = this.settings().farm || {}, cls = (this.info[id] || {}).cls; if (!s.on || !wspace(id)) return null; const { p, k, sc } = this.judge(id); if (!k.at && !k.list.length) return { level: 'loading', why: [], sites: null, score: -1 };
    return farm({ p, sigs: this.scanned(id), holes: this.map ? this.map.connections.filter(c => c.type !== 1 && (c.a === id || c.b === id)).length : 0, way: route(tree || this.tree(), id).filter(n => n.via).map(n => ({ mass: n.via.mass, eol: !!LIFE[n.via.time] })), own: this.ownCorps, cls, want: s.cls || [], scan: sc && sc.result, scanAge: sc ? Date.now() - sc.at : Infinity, now: Date.now() });
  }
  judge(id) { const c = this.memo && this.memo.get(id); if (c) return c; const j = this.judged(id); if (this.memo) this.memo.set(id, j); return j; }
  judged(id) {
    const k = this.store(id), now = Date.now(), oldest = k.list.length ? k.list[k.list.length - 1].t : 0, p = { ...profile(k.list, now, { wspace: wspace(id), since: oldest, own: this.ownCorps, apex: this.apex.list.filter(e => e.sys === id).map(e => ({ start: e.start, end: e.end, lost: e.lostIds || [], by: e.byIds || [] })) }), now }, sc = this.scans.get(id);
    const loaded = k.at || k.list.length, opt = { scan: sc && sc.result, scanAge: sc ? now - sc.at : Infinity, own: this.ownCorps, mine: [...this.chars.values()].filter(c => c.sys === id && c.ship && c.online !== false).map(c => c.ship), crew: this.own.size || 3 };
    return { p, k, sc, f: loaded ? pvp(p, opt) : { level: 'loading', kind: '', why: [] }, v: k.at || k.list.length ? verdict(p, { scan: sc && sc.result, scanAge: sc ? now - sc.at : Infinity, own: this.ownCorps }) : { level: 'loading', score: 0, why: [] } };
  }
  card(id) {
    const { p, k, sc, v, f } = this.judge(id), nm = r => ({ ...r, name: this.name(r.corp) || '...', allianceName: r.alliance ? this.name(r.alliance) : '', own: this.ownCorps.has(r.corp), info: this.corps[r.corp] || null });
    const kill = x => ({ id: x.id, t: x.t, val: x.val, ship: this.type(x.ship), type: x.ship, corp: this.name(x.corp), corpId: x.corp, by: this.name(x.by), byId: x.by, structure: isStructure(x.ship), own: this.ownCorps.has(x.corp), ownBy: this.ownCorps.has(x.by), flying: x.with.filter(w => w.type).map(w => ({ type: w.type, n: w.n, name: this.type(w.type) })), pilots: x.pilots, with: x.with.filter(w => w.type).map(w => `${w.n > 1 ? w.n + '× ' : ''}${this.type(w.type)}`).join(', ') });
    const list = this.tree(), way = route(list, id);
    return { ...this.base(id), wspace: wspace(id), verdict: v, pvp: f, pve: this.pve(id, list), residents: p.residents.map(nm), passing: p.passing.map(nm), passingCount: p.passingCount, rhythm: p.rhythm, fleet: { ...p.fleet, ships: p.fleet.ships.map(s => ({ n: s.n, type: s.type, name: this.type(s.type), dictor: DICTOR.has(group(s.type)), capital: CAPITAL.has(group(s.type)) })) }, day: p.day, week: p.week, month: p.month, hot: p.hot.map(kill), recent: p.recent.map(kill), structures: p.structures.map(kill), evictions: this.evicted(id, p), note: (this.notes[id] || {}).text || '', scans: this.history(id).slice(0, 10), before: this.before(id), sigs: this.sigView(id), last: p.last, total: p.total, since: p.since, complete: k.end, at: k.at, busy: this.loading.has('k' + id), error: this.errors.get(id) || '',
      scan: sc ? { at: sc.at, ...sc.result, link: sc.link || '', sharing: !!sc.job, shareError: sc.shareError || '' } : null, route: way.map(n => ({ id: n.id, name: this.sysName(n.id), cls: className((this.info[n.id] || {}).cls), via: this.via(n.via) })), inChain: way.length > 0 };
  }
  rows() {
    const tree = this.tree(); return tree.map(n => { const b = this.base(n.id), { p, v, f } = this.judge(n.id), skip = (this.info[n.id] || {}).cls === 7, r = p.residents[0]; return { ...b, depth: n.depth, from: n.from, via: this.via(n.via), skip, level: skip ? 'skip' : v.level, pvp: skip ? null : f, pve: skip ? null : this.pve(n.id, tree), why: v.why, score: skip ? -9 : v.score, resident: r ? { name: (r.alliance && this.name(r.alliance)) || this.name(r.corp) || '...', level: r.level, more: p.residents.length - 1, own: this.ownCorps.has(r.corp), left: r.left } : null, day: p.day.n, week: p.week.n, last: p.last, zone: p.rhythm.zone, active: p.rhythm.now, busy: this.loading.has('k' + n.id), error: this.errors.get(n.id) || '' }; });
  }
  // Połączenia, których drzewo nie pokazuje, bo zamykają pętlę
  loops() { const t = new Map(this.tree().map(n => [n.id, n.from])), seen = new Set(); return !this.map ? [] : this.map.connections.filter(c => { const k = [c.a, c.b].sort().join(); if (c.a === c.b || !t.has(c.a) || !t.has(c.b) || t.get(c.a) === c.b || t.get(c.b) === c.a || seen.has(k)) return false; seen.add(k); return true; }).map(c => ({ a: c.a, b: c.b, via: this.via(c) })); }
  state() { this.memo = new Map(); try { return this.states(); } finally { this.memo = null; } } // jedna analiza systemu na odświeżenie
  states() {
    const id = this.current(), f = this.followed(), s = this.settings(), o = this.over();
    const out = { card: id ? this.card(id) : null, peek: this.peek ? this.card(this.peek) : null, over: o ? { ...this.card(o.id), whyShown: o.why } : null, chain: this.rows(), loops: this.loops(), hunt: this.hunt(), fights: this.fightList(), homeGuess: this.guessHome(), cut: this.wayWarn(), sightings: this.sightings, watch: s.watch || [], hole: this.holeAsked ? this.hole(this.holeAsked) : null, home: s.home, homeOnMap: !!(this.map && this.map.systems.some(x => x.id === this.homeId())), lookup: !!this.lookup, follow: s.follow, who: f ? { id: f.id, name: f.name, src: f.src, at: f.at } : null,
      chars: [...this.chars.values()].filter(c => c.mine || c.sys).map(c => ({ id: c.id, name: c.name, mine: !!c.mine, sys: c.sys ? this.sysName(c.sys) : '', online: c.online })).sort((a, b) => b.mine - a.mine || a.name.localeCompare(b.name)),
      map: { set: !!this.client, ok: !!this.map && !this.mapError, at: this.mapAt, error: this.mapError, noPos: !!this.noPos }, feed: { ...this.feed, off: !s.killFeed } };
    this.flushNames(); return out;
  }
}
module.exports = { Scout, holeSize };
