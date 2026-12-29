'use strict';
// PvE potential: czy w tej dziurze da się spokojnie robić site'y. Dwie osobne rzeczy: spokój (z killi, godzin i mapy) i liczba site'ów (tylko z listy skopiowanej ze skanera).
const { ago } = require('./intel'); const H = 36e5, FRESH = 12 * H;
// sigs = ostatnia lista ze skanera { at, list }, holes = ile dziur ma system na mapie, way = dziury do domku, cls = klasa liczbowo, want = klasy wybrane przez gracza
function farm({ p, sigs = null, holes = 0, way = [], own = new Set(), cls = 0, want = [], scan = null, scanAge = Infinity, now }) {
  const why = [], add = (t, c) => why.push({ t, c: c || '' }), foes = p.residents.filter(r => !own.has(r.corp) && !r.left && r.level !== 'low'); let q = 0;
  // Spokój
  if (p.foeHot.length) { q -= 5; add('kills in the last 2 h', 'r'); } else if (p.day.n) { q -= p.day.n > 2 ? 3 : 1; add(`${p.day.n} kill${p.day.n > 1 ? 's' : ''} today`, p.day.n > 2 ? 'r' : 'y'); } else if (p.week.n <= 2) { q += 2; add(p.last ? `last kill ${ago(now - p.last)}` : 'no kills on record', 'g'); } else { q += 1; add(`${p.week.n} kills in 7 days, none today`); }
  if (!foes.length) { q += 1; add('no clear residents', 'g'); } else if (p.rhythm.now === 'high') { q -= 3; add('residents are active at this hour', 'r'); } else if (p.rhythm.now === 'low') { q += 1; add('residents are usually asleep now', 'g'); } else add('has residents', 'y');
  if (scan && scanAge < 30 * 60e3) { const c = scan.ships.filter(s => s.combat).reduce((n, s) => n + s.n, 0); if (scan.probes) { q -= 2; add('probes on your d-scan', 'r'); } if (c) add(`${c} combat ship${c > 1 ? 's' : ''} on your d-scan, count yours out`, 'y'); }
  if (holes > 3) { q -= 1; add(`${holes} holes lead here`, 'y'); } if (way.some(x => x.mass === 2)) { q -= 3; add('critical hole on the way home', 'r'); } if (way.some(x => x.eol)) { q -= 2; add('dying hole on the way home', 'r'); }
  // Site'y: brak listy to niewiadoma, a nie zero. Lista bez żadnej anomalii też nic nie mówi, bo filtr skanera mógł je ukryć.
  if (sigs && !sigs.list.some(s => s.anom)) sigs = null;
  const age = sigs ? now - sigs.at : Infinity, l = sigs ? sigs.list.filter(s => s.anom && s.kind === 'combat') : [], n = sigs ? l.length : null, names = new Map(); for (const s of l) if (s.name) names.set(s.name, (names.get(s.name) || 0) + 1);
  const extra = k => sigs ? sigs.list.filter(s => !s.anom && s.kind === k).length : 0, gas = extra('gas'), sites = n === null ? null : { n, at: sigs.at, old: age > FRESH, gas, relic: extra('relic') + extra('data'), names: [...names].sort((a, b) => b[1] - a[1]).map(([t, k]) => ({ t, k })) };
  const quiet = q >= 2 ? 2 : q >= 0 ? 1 : 0, fits = !want.length || want.includes(cls), known = sites && !sites.old; let level = !quiet ? 'low' : known ? (n >= 6 && quiet === 2 ? 'high' : n >= 3 ? 'medium' : 'low') : quiet === 2 ? 'medium' : 'low'; if (!fits) level = 'low';
  return { level, quiet, sites, fits, why: [...(fits ? [] : [{ t: 'not a class you farm', c: 'y' }]), ...why], score: (level === 'high' ? 20 : level === 'medium' ? 10 : 0) + (known ? Math.min(9, n) : 0) };
}
module.exports = { farm };
