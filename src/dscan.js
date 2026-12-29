'use strict';
// D-scan skopiowany ręcznie z gry (Ctrl+A, Ctrl+C): id typu, nazwa, typ, odległość
const { types, groups } = require('./evedata.json');
const COMBAT = new Set([26, 27, 324, 358, 419, 420, 485, 540, 541, 547, 659, 30, 831, 833, 834, 893, 894, 898, 900, 906, 963, 1201, 1305, 1534, 1538, 1972, 4594, 5120, 25, 832, 1527]);
const DICTOR = new Set([541, 894]), CAPITAL = new Set([30, 485, 547, 659, 883, 1538, 4594, 5120]), PROBE = 479, BUBBLE = 361, TOWER = 365;
const group = id => types[id] ? types[id][1] : 0, category = id => (groups[group(id)] || [])[1] || 0;
const distance = s => { const m = s.replace(/[\s\u00a0\u202f]/g, '').match(/^([\d.,]+)(AU|km|m)$/i); if (!m) return null; const au = /au/i.test(m[2]); const n = au ? parseFloat(m[1].replace(',', '.')) : +m[1].replace(/[.,]/g, ''); return au ? n * 149597870.7 : /km/i.test(m[2]) ? n : n / 1000; };
function parseDscan(text) {
  if (!text || text.length > 400000) return null; const rows = [], lines = text.trim().split(/\r?\n/);
  for (const l of lines) { const c = l.split('\t'); if (c.length !== 4 || !/^\d+$/.test(c[0]) || !/^(-|[\d.,\s\u00a0\u202f]+(AU|km|m))$/i.test(c[3].trim())) return null; rows.push({ type: +c[0], name: c[1].trim(), typeName: c[2].trim(), km: distance(c[3].trim()) }); }
  return rows.length ? rows : null;
}
function analyse(rows, prev) {
  const kind = r => { const g = group(r.type), c = category(r.type); return g === PROBE ? 'probe' : g === BUBBLE ? 'bubble' : g === 29 ? 'pod' : c === 6 ? 'ship' : c === 65 || g === TOWER ? 'structure' : 'other'; };
  const key = r => r.type + '\t' + r.name, had = new Map(); for (const r of prev || []) had.set(key(r), (had.get(key(r)) || 0) + 1);
  const ships = new Map(), out = { ships: [], structures: [], probes: 0, bubbles: 0, pods: 0, fresh: [], gone: [], system: '', first: !prev };
  const tally = new Map();
  for (const r of rows) {
    const k = kind(r), n = had.get(key(r)) || 0, isNew = !!prev && !n; if (n) had.set(key(r), n - 1); const j = r.name.match(/\bJ\d{6}\b/); if (j) tally.set(j[0], (tally.get(j[0]) || 0) + 1);
    if (k === 'probe') { out.probes++; if (isNew) out.fresh.push({ kind: k, type: r.typeName, name: r.name }); } else if (k === 'bubble') { out.bubbles++; if (isNew) out.fresh.push({ kind: k, type: r.typeName, name: r.name }); }
    else if (k === 'pod') out.pods++; else if (k === 'structure') out.structures.push({ id: r.type, name: r.name, type: r.typeName, km: r.km });
    else if (k === 'ship') {
      const g = group(r.type); let s = ships.get(r.type); if (!s) ships.set(r.type, s = { id: r.type, type: r.typeName, group: groups[g][0], n: 0, fresh: 0, near: null, combat: COMBAT.has(g), dictor: DICTOR.has(g), capital: CAPITAL.has(g) });
      s.n++; if (r.km !== null) s.near = s.near === null ? r.km : Math.min(s.near, r.km); if (isNew) { s.fresh++; out.fresh.push({ kind: 'ship', type: r.typeName, name: r.name, combat: s.combat }); }
    }
  }
  for (const r of prev || []) { const n = had.get(key(r)) || 0; if (n > 0 && ['ship', 'probe', 'bubble'].includes(kind(r))) { had.set(key(r), n - 1); out.gone.push({ kind: kind(r), type: r.typeName, name: r.name }); } }
  out.ships = [...ships.values()].sort((a, b) => b.capital - a.capital || b.dictor - a.dictor || b.combat - a.combat || b.n - a.n);
  out.system = ([...tally].sort((a, b) => b[1] - a[1])[0] || [''])[0];
  out.alarm = out.fresh.filter(f => f.kind !== 'ship' || f.combat);
  return out;
}
module.exports = { parseDscan, analyse, group, category, DICTOR, CAPITAL, COMBAT, types, groups };
