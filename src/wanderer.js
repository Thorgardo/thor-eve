'use strict';
// Klient mapy Wanderera. Wysyła wyłącznie zapytania GET, niczego na mapie nie zmienia.
const { Lane } = require('./net'), { mapSig } = require('./sigs');
const int = v => { const n = typeof v === 'string' ? parseInt(v, 10) : v; return Number.isFinite(n) ? n : null; };

// "https://host/mapa" -> { base, slug }. Token nie może iść otwartym tekstem, więc http przechodzi tylko lokalnie.
function parseMapUrl(s) {
  let u; try { u = new URL(String(s).trim()); } catch { throw new Error('Paste the full map address, for example https://wanderer.example.com/my-map'); }
  if (u.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(u.hostname)) throw new Error('The map address must start with https://');
  const slug = u.pathname.split('/').filter(Boolean).pop(); if (!slug) throw new Error('The address has no map name at the end');
  return { base: u.origin, slug: decodeURIComponent(slug) };
}
// Oznaczenia z mapy: tag oraz etykiety A, B, C, 1, 2, 3 i własna. Serwer daje etykiety jako JSON w tekście, listę albo tekst z przecinkami.
function tags(s) {
  let l = s.labels || [], own = ''; if (typeof l === 'string') try { l = JSON.parse(l); } catch { l = l.split(','); }
  if (l && !Array.isArray(l) && typeof l === 'object') { own = l.customLabel; l = l.labels; } l = (Array.isArray(l) ? l : []).map(x => String(x).trim().replace(/^l(?=[abc123]$)/, '')).filter(x => /^[abc123]$/i.test(x)).map(x => x.toUpperCase());
  return [...new Set([s.tag, ...l, own].map(x => typeof x === 'string' ? x.trim() : '').filter(Boolean))].join(' ').slice(0, 12);
}
const system = s => ({ id: int(s.solar_system_id), name: s.solar_system_name || s.original_name || s.name || '', custom: s.temporary_name || s.custom_name || (s.solar_system_name && s.name !== s.solar_system_name ? s.name : '') || '', tag: tags(s), status: int(s.status) || 0, text: [s.status, s.tag, s.description, s.temporary_name, s.custom_name, s.name, typeof s.labels === 'string' ? s.labels : JSON.stringify(s.labels || '')].filter(x => typeof x === 'string').join(' '), visible: s.visible !== false });
const connection = c => ({ a: int(c.solar_system_source), b: int(c.solar_system_target), mass: int(c.mass_status) || 0, time: int(c.time_status) || 0, size: int(c.ship_size_type), hole: c.wormhole_type || '', type: int(c.type) || 0 });
// Starsze wersje serwera nie podają systemu ani statusu online, wtedy sys = null
function character(x) {
  const c = x.character || x, pick = k => x[k] ?? c[k] ?? (x.location && x.location[k]) ?? (c.location && c.location[k]);
  const ship = pick('ship'); const online = pick('online');
  return { id: String(c.eve_id ?? x.eve_id ?? ''), name: c.name || '', corp: c.corporation_ticker || '', sys: int(pick('solar_system_id')), ship: int(ship && typeof ship === 'object' ? ship.ship_type_id ?? ship.ship : ship ?? pick('ship_type_id')), online: online === undefined ? null : !!online };
}
const statics = d => ({ id: int(d.solar_system_id), name: d.solar_system_name || '', cls: int(d.system_class), title: d.class_title || '', effect: d.effect_name || '', power: int(d.effect_power), statics: (d.statics || []).map(x => typeof x === 'string' ? x : x.name).filter(Boolean), region: d.region_name || '', sec: d.security === undefined ? null : +d.security, shattered: !!d.is_shattered });

class Wanderer {
  constructor(fetchFn, { base, slug, token }) {
    this.base = base; this.slug = slug;
    // redirect: error - token nie może wyjść na inny adres przez przekierowanie
    this.lane = new Lane(fetchFn, 250, { Authorization: 'Bearer ' + token, Accept: 'application/json' });
    this.open = new Lane(fetchFn, 250, { Accept: 'application/json' });
  }
  get(p, first) { return this.lane.json(this.base + p, { redirect: 'error' }, first).then(r => r.data ?? r); }
  async map() {
    const s = encodeURIComponent(this.slug); let d;
    try { d = await this.get(`/api/maps/${s}/systems`); if (Array.isArray(d)) d = { systems: d, connections: await this.get(`/api/maps/${s}/connections`) }; }
    catch (e) { if (e.status !== 404) throw e; d = { systems: await this.get(`/api/map/systems?slug=${s}`), connections: await this.get(`/api/map/connections?slug=${s}`) }; }
    return { systems: (d.systems || []).map(system).filter(x => x.id && x.visible), connections: (d.connections || []).map(connection).filter(x => x.a && x.b) };
  }
  async characters() { return (await this.get(`/api/map/characters?slug=${encodeURIComponent(this.slug)}`, true)).map(character).filter(c => c.id || c.name); }
  async signatures() { const l = await this.get(`/api/maps/${encodeURIComponent(this.slug)}/signatures`, true); return (Array.isArray(l) ? l : l.signatures || []).filter(s => !s.deleted).map(mapSig).filter(s => s.id && s.sys); }
  async info(id, first) {
    let e; for (const p of ['system-static-info', 'static-system-info']) try { const r = await this.open.json(`${this.base}/api/common/${p}?id=${id}`, { redirect: 'error' }, first); return statics(r.data ?? r); } catch (x) { e = x; if (x.status !== 404) break; }
    throw e;
  }
}

// Chain = wszystko połączone z domem. Trasa prowadzi najmniejszą liczbą skoków.
function chain(map, home) {
  const adj = new Map(), known = new Map(map.systems.map(s => [s.id, s])); const add = (x, y, c) => { if (!adj.has(x)) adj.set(x, []); adj.get(x).push({ to: y, c }); };
  for (const c of map.connections) if (known.has(c.a) && known.has(c.b)) { add(c.a, c.b, c); add(c.b, c.a, c); }
  const out = new Map([[home, { id: home, depth: 0, from: null, via: null }]]), q = [home];
  while (q.length) { const x = q.shift(); for (const { to, c } of adj.get(x) || []) if (!out.has(to)) { out.set(to, { id: to, depth: out.get(x).depth + 1, from: x, via: c }); q.push(to); } }
  // Kolejność drzewa: każda gałąź pod swoim rodzicem
  const kids = new Map(); for (const n of out.values()) if (n.from !== null) { if (!kids.has(n.from)) kids.set(n.from, []); kids.get(n.from).push(n); }
  const list = []; const walk = n => { list.push(n); for (const k of kids.get(n.id) || []) walk(k); }; walk(out.get(home));
  return list;
}
function route(list, id) { const m = new Map(list.map(n => [n.id, n])), r = []; for (let n = m.get(id); n; n = n.from === null ? null : m.get(n.from)) r.push(n); return r; }
// Stan dziury według źródeł Wanderera: masa 0, 1 = poniżej połowy, 2 = krytyczna; czas 1 = poniżej 1 h, 2 = 4 h, 3 = 4,5 h, wyższe to zwykły czas życia
const LIFE = { 1: 'under 1 h', 2: 'under 4 h', 3: 'under 4.5 h' };
const danger = c => c.type === 1 ? 0 : c.mass === 2 || c.time === 1 ? 2 : LIFE[c.time] ? 1 : 0;
// Droga scouta do domku: najkrótsza oraz, jeśli jest na niej zła dziura, najkrótsza omijająca złe
function wayHome(map, home, id) {
  const way = route(chain(map, home), id); if (!way.length) return null; const bad = way.filter(n => n.via && danger(n.via)).map(n => ({ from: n.id, to: n.from, level: danger(n.via), mass: n.via.mass === 2, life: LIFE[n.via.time] || '' })); if (!bad.length) return { jumps: way.length - 1, level: 0, bad, detour: 0 };
  const level = Math.max(...bad.map(b => b.level)), safe = { systems: map.systems, connections: map.connections.filter(c => danger(c) < level) }, alt = route(chain(safe, home), id); if (alt.length === way.length) return wayHome(safe, home, id); return { jumps: way.length - 1, level, bad, detour: alt.length ? alt.length - 1 : 0 };
}
module.exports = { tags, LIFE, danger, wayHome, Wanderer, parseMapUrl, chain, route, character, system, connection, statics };
