'use strict';
// Hunt: gdzie w chainie warto teraz szukać walki. Zbiera to, co THOR już wie, i zawsze mówi, skąd to wie. Bez świeżego śladu nigdy nie twierdzi, że ktoś tam jest.
const { SOFT, ago } = require('./intel'), { group } = require('./dscan'); const H = 36e5, D = 24 * H;
// p, f = profil i ocena PvP z intel.js, kills = surowa lista, way = [{ mass, eol }] kolejnych dziur na trasie, scan = ostatni d-scan
function assess({ p, f, kills = [], way = [], own = new Set(), scan = null, scanAge = Infinity, crew = 3, now }) {
  const foes = p.residents.filter(r => !own.has(r.corp) && !r.left && r.level !== 'low'), ids = new Set(foes.map(r => r.corp)), why = [], add = (t, c) => why.push({ t, c: c || '' }), r = p.rhythm;
  const hot = p.foeHot[0] && now - p.foeHot[0].t < 45 * 60e3 ? p.foeHot[0] : null, seen = scan && scanAge < 10 * 60e3 ? f.why.filter(w => /on scan|probing/.test(w) && !/nobody/.test(w)) : [], empty = f.why.includes('nobody on scan');
  // Straty od Sleeperów i straty barek czy haulerów to ślad, że tu się zarabia
  const rats = kills.filter(k => k.npc && ids.has(k.v[0]) && now - k.t < 30 * D), work = kills.filter(k => !k.npc && ids.has(k.v[0]) && SOFT.has(group(k.v[2])) && group(k.v[2]) !== 830 && now - k.t < 60 * D);
  const start = r.peak ? (r.peak[0] - new Date(now).getUTCHours() + 24) % 24 : null, soon = r.peak && r.now !== 'high' && start > 0 && start <= 2; let s = 0, when = 'cold', at = r.now === 'low' ? 'Usually asleep now' : r.peak ? 'Not their main hours' : 'No clear hours';
  if (seen.length || hot) { when = 'now'; s += 5; at = seen.length ? 'On your d-scan' : `Kill ${ago(now - hot.t)}`; for (const w of seen) add(w, 'g'); if (hot && hot.pilots <= Math.max(crew * 2, 5)) add(`${hot.pilots} attacker${hot.pilots > 1 ? 's' : ''} on a kill ${ago(now - hot.t)}`, 'g'); }
  else if (r.now === 'high' && foes.length) { when = 'hours'; s += 3; at = 'Their active hours'; } else if (soon && foes.length) { when = 'soon'; s += 1; at = `Their hours start in ${start} h`; } else if (r.now === 'low') s -= 2;
  const crit = way.filter(x => x.mass === 2).length, eol = way.filter(x => x.eol).length; if (crit) { s -= 3; add('critical mass on the way', 'r'); } if (eol) { s -= 2; add('dying hole on the way', 'r'); }
  if (empty) { s -= 2; add('nobody on your last d-scan', 'y'); }
  if (rats.length) { s += Math.min(3, 1 + rats.length); add(`runs sites: ${rats.length} loss${rats.length > 1 ? 'es' : ''} to NPCs in 30 days, last ${ago(now - rats[0].t)}`, 'c'); }
  if (work.length) { s += Math.min(2, work.length); add(`lost ${work.length} hauler${work.length > 1 ? 's' : ''} or miner${work.length > 1 ? 's' : ''} in 60 days`, 'c'); }
  if (p.week.n >= 5) { s += 1; add(`${p.week.n} kills in 7 days`); } if (!foes.length) { s -= 1; add('no clear residents', 'y'); }
  const gang = p.fleet.gang, seenGang = hot ? hot.pilots : 0, blob = Math.max(gang, seenGang) > Math.max(crew * 2, 5); if (blob) { s -= 3; add(seenGang > gang ? `${seenGang} of them on that kill, you have ${crew}` : `usual gang ${gang}, you have ${crew}`, 'r'); } else if (gang && gang <= crew) { s += 1; add(`usual gang ${gang}, your size`, 'g'); } if (p.fleet.capital >= 2) { s -= 1; add(`capitals on ${p.fleet.capital} kills`, 'r'); }
  s -= .5 * Math.max(0, way.length - 1);
  const tip = [blob ? 'Pick off singles near the exit, do not take the gang' : (work.length || rats.length) && gang <= Math.max(2, crew) ? 'Cloaky tackle first: a Sabre or a T3 cruiser, then land the rest' : gang ? `Expect about ${gang}, watch for a second wave` : 'Scout it cloaked first', p.fleet.capital >= 2 ? 'bring neuts and stay away from their structure' : '', p.fleet.cloaky >= 3 ? 'they use cloaks, so d-scan will not show everybody' : ''].filter(Boolean).slice(0, 2).join('; ');
  const level = !foes.length && when !== 'now' ? 'skip' : when === 'now' && s >= 5 && !crit && !blob ? 'go' : s >= 4 ? 'good' : s >= 1 ? 'maybe' : 'skip'; return { score: Math.round(s * 10) / 10, level, when, at, why: why.sort((a, b) => (b.c === 'r') - (a.c === 'r')).slice(0, 6), tip, gang, max: p.fleet.maxGang };
}
module.exports = { assess };
