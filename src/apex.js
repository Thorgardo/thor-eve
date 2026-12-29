'use strict';
// Evictiony z publicznego serwera EVE Apex (tylko odczyt, bez klucza). Lista dotyczy 30 dni i odświeża się u nich co kilka godzin.
const { B } = require('./guard');
const party = l => (l || []).slice(0, 3).map(c => ({ corp: c.corp_name || '', alliance: c.alliance_name || '' }));
const slimEviction = e => ({ sys: e.system_id, start: Date.parse(e.start_time), end: Date.parse(e.end_time), isk: Math.round(e.total_isk || 0), n: (e.clues && e.clues.structure_count) || (e.structures || []).length, lost: party(e.holding_corps), by: party([...(e.basher_corps || [])].sort((a, b) => (b.structure_hits || 0) - (a.structure_hits || 0))), src: 'EVE Apex', lostIds: (e.holding_corps || []).map(c => c.corp_id), byIds: (e.basher_corps || []).map(c => c.corp_id) });
async function evictions(fetchFn, headers) {
  const r = await fetchFn(B.apex + '/mcp', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_wormhole_overview', arguments: { view: 'evictions', period: '30d', limit: 50 } } }), signal: AbortSignal.timeout(40000) });
  if (!r.ok) throw new Error('EVE Apex returned ' + r.status); const t = await r.text(), d = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); if (!d.result || d.result.isError) throw new Error('EVE Apex sent an error');
  const c = d.result.structuredContent || JSON.parse(d.result.content[0].text); if (!Array.isArray(c.entries)) throw new Error('EVE Apex sent an unexpected answer');
  return c.entries.map(slimEviction).filter(e => e.sys && e.end);
}
module.exports = { evictions, slimEviction };
