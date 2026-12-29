'use strict';
// Lista sygnatur skopiowana z okna skanera: ID, rodzaj, grupa, nazwa, sygnał, odległość. Porównuje ją z poprzednią i z mapą.
const ANOM = /anomal|аномали|어노말리|Cosmic Anomaly/i, GROUP = [['wh', /worm|червоточ|trou de ver|wurmloch|웜홀/i], ['gas', /gas|gaz|газов|가스/i], ['data', /data|donn|daten|информацион|데이터/i], ['relic', /reli[ck]|археолог|유물/i], ['ore', /\bore\b|minerai|mineral|астероид|채광/i], ['combat', /combat|kampf|боев|전투/i]];
const kindOf = t => { const g = GROUP.find(x => x[1].test(t || '')); return g ? g[0] : ''; };
function parseSigs(text) {
  const out = new Map(); let lines = 0; for (const l of String(text || '').split(/\r?\n/)) { if (!l.trim()) continue; lines++; const c = l.split('\t').map(x => x.trim()); if (c.length < 3 || !/^[A-Z]{3}-\d{3}$/.test(c[0])) continue; out.set(c[0], { id: c[0], anom: ANOM.test(c[1]), kind: kindOf(c[2]), name: c[3] || '' }); }
  return out.size && out.size >= lines / 2 ? [...out.values()] : null;
}
const mapSig = s => ({ id: String(s.eve_id || '').toUpperCase(), sys: +s.solar_system_id || 0, kind: kindOf(s.group), anom: ANOM.test(String(s.kind || '').replace('_', ' ')), name: s.temporary_name || s.name || '', hole: /^[A-Z]\d{3}$/.test(s.type || '') ? s.type : '', to: +s.linked_system_id || 0 });
// prev: poprzednia lista z tego systemu, onMap: sygnatury z mapy albo null, gdy mapy nie ma
function compareSigs(list, prev, onMap) {
  const now = list.filter(s => !s.anom), ids = new Set(now.map(s => s.id)), was = (prev || []).filter(s => !s.anom), old = new Map(was.map(s => [s.id, s])), map = onMap && new Map(onMap.filter(s => !s.anom).map(s => [s.id, s]));
  const rows = now.map(s => { const o = old.get(s.id), m = map && map.get(s.id); return { ...s, kind: s.kind || (o && o.kind) || (m && m.kind) || '', name: s.name || (o && o.name) || '', hole: m ? m.hole : '', to: m ? m.to : 0, isNew: !!prev && !o, noMap: !!map && !m }; });
  return { rows, anoms: list.length - now.length, first: !prev, map: !!map, gone: was.filter(s => !ids.has(s.id)), stale: map ? [...map.values()].filter(s => !ids.has(s.id)) : [], open: rows.filter(s => !s.kind).length };
}
module.exports = { parseSigs, compareSigs, mapSig };
