'use strict';
// Sprawdzenie pilota: nick -> ESI (kto to) -> zKillboard (co robi). Tylko odczyt i tylko po ruchu gracza.
const { slim, rhythm, npcCorp, SOFT, CLOAKY } = require('./intel'), { group, category, DICTOR, CAPITAL } = require('./dscan');
const D = 864e5, CYNO = new Set([21096, 28646, 52694]), LOGI = new Set([832, 1527, 1538]);
const CLOAK = new Set([11370, 11577, 11578, 11744, 14234, 14776, 14778, 14780, 14782, 15790, 16126, 20561, 20563, 20565, 32260]);
// Nick z gry: zwykły tekst (Show Info, Copy Name) albo link do postaci, <a href="showinfo:1377//id"> lub <url=showinfo:...>, także w środku zdania
const LINK = /<(?:a\s[^>]*?href="?|url=)showinfo:13(?:7[3-9]|8[0-6])\/\/\d+[^>]*>([^<]{3,60})</i, ENT = { amp: '&', apos: "'", quot: '"', nbsp: ' ', '#39': "'", '#x27': "'", '#160': ' ' };
function cleanName(text) {
  const raw = String(text || '').slice(0, 4000), link = LINK.exec(raw), t = (link ? link[1] : raw.replace(/<[^>]{0,400}>/g, '')).replace(/&(amp|apos|quot|nbsp|#39|#x27|#160);/gi, (m, e) => ENT[e.toLowerCase()]).replace(/[’`]/g, "'").replace(/[\u200b-\u200f\ufeff]/g, '').replace(/[ \u00a0]+/g, ' ').trim();
  return t.length >= 3 && t.length <= 37 && /^[A-Za-z0-9][A-Za-z0-9 '.-]*$/.test(t) ? t : '';
}
const median = l => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
const tally = l => { const m = new Map(); for (const x of l) if (x) m.set(x, (m.get(x) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };

// raw = ostatnie kille i straty z zKillboard (do 200), stats = podsumowanie całego konta
function analyse(raw, id, stats, now) {
  const all = raw.map(x => ({ k: slim(x), x })).filter(e => e.k && !e.k.npc).sort((a, b) => b.k.t - a.k.t), full = raw.length >= 100, oldest = raw.length ? Math.min(...raw.map(x => Date.parse(x.killmail_time))) : now;
  const kills = all.filter(e => e.k.v[3] !== id), losses = all.filter(e => e.k.v[3] === id), mine = k => (k.a.find(a => a[3] === id) || [])[2] || 0, men = k => k.a.filter(a => a[3]).length, within = (l, d) => l.filter(e => now - e.k.t < d * D);
  const recent = within(all, 90), used = recent.length >= 5 ? recent : all, ship = e => e.k.v[3] === id ? e.k.v[2] : mine(e.k), flies = used.map(ship).filter(t => category(t) === 6 && group(t) !== 29), count = s => flies.filter(t => s.has(group(t))).length;
  const near = within(kills, 90), base = near.length >= 5 ? near : kills, sizes = base.map(e => men(e.k)), solo = base.length ? sizes.filter(n => n === 1).length / base.length : 0;
  const fit = (e, set) => ((e.x.victim || {}).items || []).some(i => i.flag >= 27 && i.flag <= 34 && set.has(i.item_type_id)), cyno = losses.filter(e => fit(e, CYNO)), cloak = within(losses, 365).filter(e => fit(e, CLOAK));
  const k30 = within(kills, 30).length, l30 = within(losses, 30).length, r = rhythm(all.map(e => e.k), new Set(), now), lk = kills[0], ll = losses.find(e => group(e.k.v[2]) !== 29) || losses[0], st = stats || {}, total = (st.shipsDestroyed || 0) + (st.shipsLost || 0) || all.length;
  const p = { k30, l30, more: full && now - oldest < 30 * D, total: { kills: st.shipsDestroyed || kills.length, losses: st.shipsLost || losses.length, danger: st.dangerRatio === undefined ? null : Math.round(st.dangerRatio) }, solo, gang: median(sizes), max: Math.max(0, ...sizes), rhythm: { peak: r.peak, zone: r.zone, now: r.now },
    ships: tally(flies).slice(0, 5).map(([type, n]) => ({ type, n })), dictor: count(DICTOR), capital: count(CAPITAL), logi: count(LOGI), covert: count(CLOAKY), soft: losses.filter(e => SOFT.has(group(e.k.v[2])) && group(e.k.v[2]) !== 830 && now - e.k.t < 365 * D).length, bombs: within(kills, 90).filter(e => (e.x.attackers || []).some(a => a.character_id === id && a.weapon_type_id && BOMBS.has(a.weapon_type_id))).length,
    cyno: cyno.length ? { n: cyno.length, t: cyno[0].k.t, type: cyno[0].k.v[2] } : null, cloak: cloak.length, wspace: all.length ? all.filter(e => e.k.sys >= 31000000 && e.k.sys < 32000000).length / all.length : 0, places: tally(recent.map(e => e.k.sys)).slice(0, 3).map(([sys, n]) => ({ sys, n })), seen: Object.fromEntries([...all].reverse().map(e => [e.k.sys, e.k.t])),
    kill: lk ? { id: lk.k.id, t: lk.k.t, sys: lk.k.sys, ship: lk.k.v[2], mine: mine(lk.k), men: men(lk.k) } : null, loss: ll ? { id: ll.k.id, t: ll.k.t, sys: ll.k.sys, ship: ll.k.v[2], men: men(ll.k), val: ll.k.val } : null };
  return { ...p, ...verdict(p, total, now) };
}
const BOMBS = new Set(require('./bombs.json'));
// Jedna linijka dla scouta i kolor. Zawsze z powodem, bo to tylko wniosek z killi.
function verdict(p, total, now) {
  let s = 0; const last = Math.max(p.kill ? p.kill.t : 0, p.loss ? p.loss.t : 0), hot = p.kill && now - p.kill.t < 2 * 36e5;
  s += p.k30 >= 20 ? 3 : p.k30 >= 5 ? 2 : p.k30 ? 1 : 0; if (p.total.kills >= 20 && p.total.danger >= 70 && now - last < 90 * D) s++; if (p.dictor >= 2) s++; if (p.capital >= 2) s++; if (p.cyno) s += 2; if (p.rhythm.now === 'high' && p.k30) s++; if (hot) s += 2; if (p.k30 >= 5 && p.solo >= .3) s++;
  const kind = p.cyno && now - p.cyno.t < 365 * D ? 'Possible cyno' : p.k30 >= 5 ? p.solo >= .4 ? 'Solo hunter' : p.gang <= 5 ? 'Small gang hunter' : 'Fleet fighter' : p.soft >= 3 && p.soft > p.k30 ? 'Easy target, flies haulers or miners' : total < 3 ? 'Almost no history, may be an alt' : now - last > 180 * D ? 'No fights in half a year' : 'Fights now and then';
  return { level: s >= 5 ? 'danger' : s >= 2 ? 'caution' : total < 3 ? 'unknown' : 'quiet', kind };
}

class PilotCheck {
  constructor({ scout, settings, notify }) { Object.assign(this, { scout, settings, notify }); this.open = false; this.cur = null; this.cache = new Map(); this.seq = 0; this.msg = ''; }
  show(on) { this.open = !!on; if (!on) { this.seq++; this.cur = null; this.msg = ''; } this.notify(); }
  say(msg) { this.cur = null; this.seq++; this.msg = msg; this.open = true; this.notify(); }
  async check(text) {
    const name = cleanName(text); this.open = true; if (!name) { this.say(String(text || '').trim() ? 'That is not a pilot name' : 'Copy or type a pilot name'); return false; }
    const s = this.scout, n = ++this.seq, live = () => n === this.seq, old = this.cache.get(name.toLowerCase()); this.msg = ''; if (old && Date.now() - old.at < 600e3) { this.cur = old; this.notify(); return true; }
    const c = this.cur = { name, busy: true, at: 0 }; this.notify();
    try {
      const r = await s.esi.json(s.esiBase + '/universe/ids', { method: 'POST', body: JSON.stringify([name]) }, true), hit = (r.characters || []).find(x => x.name.toLowerCase() === name.toLowerCase()); if (!live()) return false;
      if (!hit) { this.say(`No pilot named ${name}`); return false; }
      Object.assign(c, { id: hit.id, name: hit.name }); this.notify();
      const get = (u, d) => s.esi.json(s.esiBase + u, {}, true).catch(() => d), zk = u => s.zk.json(s.zkBase + u, {}, true);
      const who = (async () => { const [i, h] = await Promise.all([get(`/characters/${c.id}`, {}), get(`/characters/${c.id}/corporationhistory`, [])]); Object.assign(c, { corp: i.corporation_id || 0, alliance: i.alliance_id || 0, born: Date.parse(i.birthday) || 0, sec: typeof i.security_status === 'number' ? i.security_status : null, joined: h[0] ? Date.parse(h[0].start_date) : 0 }); await s.nameAll([c.corp, c.alliance].filter(Boolean)); if (live()) this.notify(); })();
      // Lane bierze pilną robotę od końca, dlatego najpierw podsumowanie, a kille wskoczą przed nie
      const st = zk(`/api/stats/characterID/${c.id}/`).catch(() => null), raw = await zk(`/api/characterID/${c.id}/`); if (!Array.isArray(raw)) throw new Error('zkillboard.com sent an unexpected answer');
      const fill = async stats => { c.fight = analyse(raw, c.id, stats, Date.now()); const f = c.fight, sys = [...f.places, f.kill, f.loss].filter(Boolean).map(x => x.sys); await s.nameAll([...f.ships.map(x => x.type), f.kill && f.kill.ship, f.kill && f.kill.mine, f.loss && f.loss.ship, ...sys.filter(x => !s.info[x])].filter(Boolean)); if (live()) this.notify(); };
      await fill(null); await fill(await st); await who; c.at = Date.now(); this.cache.set(name.toLowerCase(), c); if (this.cache.size > 50) this.cache.delete(this.cache.keys().next().value);
    } catch (e) { c.error = e.message; } finally { c.busy = false; if (live()) this.notify(); }
    return true;
  }
  // Powiązania z chainem liczymy przy każdym odświeżeniu, bo mapa się zmienia
  ties(c) {
    const s = this.scout, out = [], w = (this.settings().watch || []).find(x => x.id === c.corp || (c.alliance && x.id === c.alliance)); if (c.corp && s.ownCorps.has(c.corp)) return [{ k: 'own', text: 'Your corp' }];
    if (w) out.push({ k: w.foe ? 'foe' : 'target', text: `${w.foe ? 'Watched enemy' : 'Watched target'}: ${w.name}` });
    const t = s.tree(), far = n => n.depth ? `${n.depth} j from home` : 'your home'; if (c.corp) for (const n of t) { const r = s.kills.has(n.id) && s.judge(n.id).p.residents.find(x => x.corp === c.corp && !x.left); if (r) { out.push({ k: 'lives', text: `Corp lives in ${s.sysName(n.id)}, ${far(n)}` }); break; } }
    if (c.fight) { const near = t.map(n => ({ n, t: c.fight.seen[n.id] || 0 })).filter(x => Date.now() - x.t < 30 * D).sort((a, b) => b.t - a.t)[0]; if (near) out.push({ k: 'seen', text: `Fought in ${s.sysName(near.n.id)}, ${far(near.n)}`, t: near.t }); } return out.slice(0, 3);
  }
  state() {
    const s = this.scout, c = this.cur, ty = t => t ? s.type(t) : '', sy = id => s.info[id] ? s.info[id].name : s.names[id] || s.sysName(id); if (!c) return { open: this.open, msg: this.msg, pilot: null }; const f = c.fight, at = x => x && { ...x, sysName: sy(x.sys), shipName: ty(x.ship), mineName: ty(x.mine) };
    return { open: this.open, msg: this.msg, pilot: { id: c.id || 0, name: c.name, busy: c.busy, error: c.error || '', corp: c.corp || 0, corpName: c.corp ? s.name(c.corp) : '', alliance: c.alliance || 0, allianceName: c.alliance ? s.name(c.alliance) : '', born: c.born || 0, sec: c.sec === undefined ? null : c.sec, joined: c.joined || 0, npc: !!c.corp && npcCorp(c.corp), ties: this.ties(c),
      fight: f ? { ...f, seen: undefined, ships: f.ships.map(x => ({ ...x, name: ty(x.type) })), places: f.places.map(x => ({ ...x, name: sy(x.sys) })), kill: at(f.kill), loss: at(f.loss), cyno: f.cyno && { ...f.cyno, ship: ty(f.cyno.type) } } : null } };
  }
}
module.exports = { PilotCheck, analyse, cleanName };
