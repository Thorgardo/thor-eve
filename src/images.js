'use strict';
// Ikony statków i loga corpów z oficjalnego serwera obrazków CCP. Okna dostają je tylko przez adres thor-img:, a pliki zostają na dysku.
const fs = require('fs'), path = require('path');
const BASE = process.env.OH_IMG || 'https://images.evetech.net', KIND = { type: ['types', 'icon'], corp: ['corporations', 'logo'], alliance: ['alliances', 'logo'], char: ['characters', 'portrait'] };
function images(fetchFn, dir, headers) {
  fs.mkdirSync(dir, { recursive: true }); const busy = new Map();
  const ok = b => new Response(b, { headers: { 'content-type': b[0] === 0x89 ? 'image/png' : 'image/jpeg', 'cache-control': 'max-age=604800' } });
  return async url => {
    const m = /^thor-img:\/\/(type|corp|alliance|char)\/(\d{1,12})\/?$/.exec(url); if (!m) return new Response(null, { status: 404 });
    const f = path.join(dir, `${m[1]}-${m[2]}`); try { if (m[1] === 'type' || Date.now() - fs.statSync(f).mtimeMs < 30 * 864e5) return ok(fs.readFileSync(f)); } catch { /* jeszcze nie pobrany */ }
    if (!busy.has(f)) busy.set(f, (async () => { const [a, b] = KIND[m[1]], r = await fetchFn(`${BASE}/${a}/${m[2]}/${b}?size=${m[1] === 'char' ? 128 : 64}`, { headers, signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error('images ' + r.status); const d = Buffer.from(await r.arrayBuffer()); if (d.length > 2e6 || !(d[0] === 0x89 || d[0] === 0xff)) throw new Error('not an image'); fs.writeFileSync(f, d); return d; })().finally(() => busy.delete(f)));
    try { return ok(await busy.get(f)); } catch { return new Response(null, { status: 404 }); }
  };
}
module.exports = { images };
