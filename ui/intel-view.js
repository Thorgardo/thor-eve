// Wspólne kawałki karty systemu: zakładka Scout i nakładka w grze
// Przeglądarka gubi klik, gdy element zniknie między wciśnięciem a puszczeniem przycisku. Dlatego okno nie przerysowuje się, póki przycisk jest wciśnięty; robi to zaraz potem.
let press = 0; const waiting = new Set(), free = () => { press = 0; const l = [...waiting]; waiting.clear(); for (const f of l) f(); };
const held = fn => { if (!press || Date.now() - press > 1500) return false; waiting.add(fn); return true; };
addEventListener('pointerdown', () => { press = Date.now(); setTimeout(() => { if (press && Date.now() - press >= 1500) free(); }, 1600); }, true); addEventListener('click', () => { press = 0; }, true); for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, () => setTimeout(free, 0), true);
const tagPill = t => t ? Object.assign(mk('span', t, 'tag'), { title: 'Tag from the map' }) : null;
const mk = (t, x, c) => { const e = document.createElement(t); if (x !== undefined && x !== null) e.textContent = x; if (c) e.className = c; return e; };
const box = (c, ...n) => { const e = mk('div', null, c); e.append(...n.filter(x => x !== null && x !== undefined)); return e; };
const RISK = { danger: 'Dangerous', caution: 'Be careful', quiet: 'Quiet', unknown: 'No data', loading: 'Loading', skip: 'Not checked' };
const PVP = { high: 'High', medium: 'Medium', low: 'Low', unknown: 'Unknown', loading: 'Loading' }, KIND = { gank: 'easy targets', fight: 'a fight', outnumbered: 'you are outnumbered' };
const pvpText = f => PVP[f.level] + (f.kind ? ', ' + KIND[f.kind] : '');
const SURE = { high: 'high confidence', medium: 'medium confidence', low: 'low confidence' };
const since = t => { if (!t) return 'never'; const m = (Date.now() - t) / 60e3; return m < 1 ? 'just now' : m < 60 ? Math.round(m) + ' min ago' : m < 2880 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; };
const risk = l => mk('span', RISK[l], 'risk ' + l);
const holeText = v => !v ? '' : [v.gate ? 'gate' : v.hole || 'hole', v.mass === 1 && 'half mass', v.mass === 2 && 'critical mass', v.life && 'closes in ' + v.life, v.frigate && 'frigates only'].filter(Boolean).join(', ');
const names = l => l.map(x => x.corp).join(', ');
const corpText = i => !i || !i.n ? '' : [`${i.n} pilots`, i.joined !== undefined && i.left !== undefined && `+${i.joined} −${i.left} in 30 d`, i.since && Date.now() - i.since < 90 * 864e5 && (i.alliance ? 'joined alliance ' : 'left alliance ') + since(i.since)].filter(Boolean).join(', ');
const staticText = l => l.map(s => s.to ? `${s.code} to ${s.to}` : s.code).join(', ');
const peakText = r => !r.peak ? '' : `${String(r.peak[0]).padStart(2, '0')}:00 to ${String(r.peak[1]).padStart(2, '0')}:00 EVE time (${r.zone}), ${Math.round(r.share * 100)}% of their active hours`;
const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const scanLine = s => [many(s.ships.reduce((n, x) => n + (x.combat ? x.n : 0), 0), 'combat ship'), s.probes && many(s.probes, 'probe'), s.bubbles && many(s.bubbles, 'bubble'), s.structures.length && many(s.structures.length, 'structure')].filter(Boolean).join(', ');

// Znaki 16×16 rysowane kreską, w kolorze tekstu
const ICO = { risk: 'M8 2l6.5 11.5h-13zM8 6.5v3.5M8 11.6v.6', pvp: 'M8 1.5v4M8 10.5v4M1.5 8h4M10.5 8h4M8 3.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 0 0 0-9', kill: 'M4 11V8a4 4 0 1 1 8 0v3h-2v2H6v-2zM6.3 8v.8M9.7 8v.8', clock: 'M8 2a6 6 0 1 0 0 12a6 6 0 0 0 0-12M8 4.5V8l2.5 1.5', evict: 'M2.5 13.5h11M4 13.5v-6l4-3 4 3M9 7l-2 2.5 2.5 1L8 13.5M12.5 2.5l-2 2', home: 'M2 8l6-5.5L14 8M4 7v6.5h8V7', bubble: 'M8 2a6 6 0 1 0 0 12a6 6 0 0 0 0-12M8 6.3a1.7 1.7 0 1 0 0 3.4a1.7 1.7 0 0 0 0-3.4', capital: 'M1.5 9l3-3h6l4 3-4 3h-6zM6 6V3.5h2.5V6', cloak: 'M2 8s2.2-4 6-4 6 4 6 4-2.2 4-6 4-6-4-6-4M3 13L13 3', hauler: 'M2 5h8v6H2zM10 7h2.5L14 9v2h-4M4.5 11v1.5M11.5 11v1.5', probe: 'M8 8m-1.2 0a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0M4.5 11.5a5 5 0 0 1 0-7M11.5 4.5a5 5 0 0 1 0 7', structure: 'M8 1.5l4 3v7l-4 3-4-3v-7zM4 4.5l4 3 4-3M8 7.5v7', gang: 'M5.5 7a2 2 0 1 0 0-4a2 2 0 0 0 0 4M2 13c0-2.5 1.5-4 3.5-4S9 10.5 9 13M10.5 7.5a1.7 1.7 0 1 0 0-3.4M11 9.3c1.8.2 3 1.5 3 3.7', star: 'M8 1.5l1.3 5.2L14.5 8l-5.2 1.3L8 14.5 6.7 9.3 1.5 8l5.2-1.3z', scan: 'M2 12a8.5 8.5 0 0 1 12 0M4.5 9.5a5 5 0 0 1 7 0M8 12.5v.5', ship: 'M8 1.5l2.5 6 3 4-3-.8L8 14l-2.5-3.3-3 .8 3-4z' };
function ico(k, title) { const N = 'http://www.w3.org/2000/svg', s = document.createElementNS(N, 'svg'), a = document.createElementNS(N, 'path'); s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('class', 'ico'); a.setAttribute('d', ICO[k] || ICO.star); s.append(a); if (title) { const t = document.createElementNS(N, 'title'); t.textContent = title; s.prepend(t); } else s.setAttribute('aria-hidden', 'true'); return s; }
const tip = (e, t) => { if (t) e.title = t; return e; };
// Obrazek z serwera CCP; gdy go nie ma, zostaje puste pole tej samej wielkości
const pic = (kind, id, size, title) => { const w = mk('span', null, 'pic'); w.style.setProperty('--s', size + 'px'); if (title) w.title = title; if (id) { const i = document.createElement('img'); i.alt = title || ''; i.width = i.height = size; i.onerror = () => i.remove(); i.src = `thor-img://${kind}/${id}`; w.append(i); } return w; };
const clsKey = c => ({ 'High-sec': 'hs', 'Low-sec': 'ls', 'Null-sec': 'ns', Thera: 'th', Pochven: 'ns', Drifter: 'dr' })[c] || String(c || 'x').toLowerCase();
const clsShort = c => ({ 'High-sec': 'HS', 'Low-sec': 'LS', 'Null-sec': 'NS', Thera: 'TH', Pochven: 'PV', Drifter: 'DR' })[c] || c || '?';
const cls = (c, t) => tip(mk('span', clsShort(c), 'cls k-' + clsKey(c)), t || c);
const EFFECT = { pulsar: 'pu', 'black hole': 'bh', 'cataclysmic variable': 'cv', magnetar: 'mg', 'red giant': 'rg', 'wolf-rayet star': 'wr', 'wolf rayet star': 'wr', 'wolf-rayet': 'wr' };
const effect = e => { const x = box('eff e-' + (EFFECT[e.toLowerCase()] || 'no'), ico('star'), mk('span', e)); return x; };
const mass = n => n >= 1e9 ? +(n / 1e9).toFixed(2) + 'B kg' : Math.round(n / 1e6) + 'M kg';
const holeInfo = h => h.exit ? 'K162 is the far side of another hole, so its size depends on the type on the other end' : !h.jump ? '' : `Leads to ${h.to || '?'}, lives ${h.life} h, total mass ${mass(h.total)}, one ship ${mass(h.jump)}: ${h.fits}`;
const statChip = s => tip(box('stat', mk('span', s.code), s.to ? cls(s.to) : null), `Static ${s.code}. ${holeInfo(s)}`);
const SIG = { wh: ['Wormhole', 'c'], gas: ['Gas', 'g'], data: ['Data', ''], relic: ['Relic', ''], ore: ['Ore', ''], combat: ['Combat', ''] };
const meter = (n, max, c) => { const e = box('mtr ' + (c || '')); for (let i = 0; i < max; i++) e.append(mk('i', null, i < n ? 'on' : '')); return e; };
const mark = (k, text, c, title) => tip(box('mk ' + (c || ''), ico(k), text === '' || text === undefined ? null : mk('span', text)), title);
