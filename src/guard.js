'use strict';
// THOR tylko czyta. Każde zapytanie do sieci przechodzi tędy i wszystko, co mogłoby coś zmienić, pada tutaj, zanim wyjdzie z komputera.
// POST wolno wyłącznie tam, gdzie serwis tak przyjmuje samo pytanie, oraz na dscan.info po ruchu gracza (share).
const E = process.env, B = { esi: E.OH_ESI || 'https://esi.evetech.net', apex: E.OH_APEX || 'https://eveapex.com', dscan: E.OH_DSCAN || 'https://dscan.info' };
const ASK = [B.esi + '/universe/names', B.esi + '/universe/ids', B.esi + '/characters/affiliation', B.apex + '/mcp'];
const APEX_TOOLS = new Set(['get_wormhole_overview']);
class ReadOnlyError extends Error {}
function check(url, o = {}) {
  const m = String(o.method || 'GET').toUpperCase(), u = String(url).split('?')[0].replace(/\/$/, ''), h = Object.keys(o.headers || {}).map(x => x.toLowerCase()); if (m === 'GET') { if (o.body) throw new ReadOnlyError('THOR is read-only: GET with a body'); return; }
  const no = () => { throw new ReadOnlyError(`THOR is read-only: ${m} to ${new URL(url).host} was blocked`); };
  if (m !== 'POST' || h.includes('authorization')) no(); // token mapy nigdy nie idzie z niczym innym niż GET
  if (u.startsWith(B.esi + '/route/') && /^\/route\/\d+\/\d+$/.test(u.slice(B.esi.length))) return; // liczenie trasy: samo pytanie
  if (o.share === true && u === B.dscan) return; if (!ASK.includes(u)) no();
  if (u === B.apex + '/mcp') { let b; try { b = JSON.parse(o.body); } catch { no(); } if (b.method !== 'tools/call' || !APEX_TOOLS.has(b.params && b.params.name)) no(); }
}
const readOnly = fetchFn => async (url, o = {}) => { check(url, o); const { share, ...rest } = o; return fetchFn(url, rest); };
module.exports = { readOnly, check, ReadOnlyError, B };
