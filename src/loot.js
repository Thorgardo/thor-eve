'use strict';
// Eksport z okna floty: Time \t Character \t Item Type \t Quantity \t Item Group
function decode(buf) {
  if (buf[0] === 0xff && buf[1] === 0xfe) return buf.toString('utf16le').replace(/^\uFEFF/, '');
  return buf.toString('utf8').replace(/^\uFEFF/, '');
}
function parseLoot(text) {
  const rows = [], lines = text.split(/\r?\n/);
  if (!/\t/.test(lines[0] || '')) return rows;
  for (const l of lines.slice(1)) {
    const c = l.split('\t'); if (c.length < 4) continue;
    const m = c[0].match(/(\d{4})\.(\d\d)\.(\d\d) (\d\d):(\d\d)/); const qty = parseInt(c[3].replace(/[^\d]/g, ''), 10);
    if (!m || !qty) continue;
    rows.push({ t: Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]), who: c[1].trim(), item: c[2].trim(), qty, group: (c[4] || '').trim() });
  }
  return rows;
}
// Gra zapisuje sumę na (pilot, przedmiot), nie pojedyncze podniesienia. Różnica między
// kolejnymi eksportami tej samej floty daje faktyczne nowe podniesienia.
function buildSessions(exports) {
  const sessions = [];
  for (const ex of [...exports].sort((a, b) => a.time - b.time)) {
    if (!ex.rows.length) continue;
    const cur = new Map();
    for (const r of ex.rows) { const k = r.who + '\t' + r.item, p = cur.get(k); if (p) { p.qty += r.qty; p.t = Math.max(p.t, r.t); } else cur.set(k, { ...r }); }
    let s = sessions[sessions.length - 1];
    if (s) {
      let shared = 0, drop = false;
      for (const [k, r] of cur) { const p = s.totals.get(k); if (p) { shared++; if (r.qty < p.qty) drop = true; } }
      if (!shared || drop || ex.time - s.last > 12 * 3600e3) s = null;
    }
    if (!s) sessions.push(s = { id: ex.file, start: ex.time, last: ex.time, files: [], totals: new Map(), events: [] });
    const first = !s.files.length;
    for (const [k, r] of cur) { const p = s.totals.get(k), d = r.qty - (p ? p.qty : 0); if (d > 0) s.events.push({ t: r.t, who: r.who, item: r.item, group: r.group, qty: d, total: r.qty, first }); s.totals.set(k, r); }
    s.files.push(ex.file); s.last = ex.time;
  }
  return sessions.map(s => {
    const totals = [...s.totals.values()]; s.events.sort((a, b) => b.t - a.t);
    return { id: s.id, start: Math.min(...totals.map(r => r.t)), last: s.last, files: s.files, totals, events: s.events };
  }).reverse();
}
module.exports = { parseLoot, buildSessions, decode };
