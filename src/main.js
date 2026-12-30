'use strict';
const { app, BrowserWindow, ipcMain, globalShortcut, screen, dialog, shell, clipboard, net, session, safeStorage, protocol } = require('electron');
const fs = require('fs'), path = require('path');
const { Tailer, Replay, NAME } = require('./tailer'); const { parseLoot, buildSessions, decode } = require('./loot'); const { Scout } = require('./scout'), { GateCheck, suggest } = require('./gates'), { PilotCheck, cleanName } = require('./pilot'), roll = require('./roll'), { Place } = require('./place'), { parseMapUrl } = require('./wanderer'), { readOnly } = require('./guard'); // Moduł walki (zakładki Combat i Fleet log, nakładki DPS, celów i atakujących) jest na razie wyłączony. Zmień na true, żeby wrócił.
const COMBAT = process.env.OH_COMBAT === '1' || false;
const safeFetch = readOnly((u, o) => net.fetch(u, o));
if (process.env.OH_USERDATA) app.setPath('userData', process.env.OH_USERDATA); else try { require('./migrate').migrate(path.join(app.getPath('appData'), 'Overheat'), app.getPath('userData')); } catch (e) { console.error(e.message); }
const CREDITS = { author: 'https://zkillboard.com/character/97043375/', wanderer: 'https://developers.eveonline.com/docs/community/wanderer/', referral: 'https://www.eveonline.com/signup?invc=74d7d1dc-1d26-4228-9e95-ca67e6b23d3f', zkill: 'https://zkillboard.com/', esi: 'https://developers.eveonline.com/', apex: 'https://eveapex.com/', who: 'https://evewho.com/', dscan: 'https://dscan.info/', anoikis: 'https://anoikis.info/' };
if (!app.requestSingleInstanceLock()) app.quit();
protocol.registerSchemesAsPrivileged([{ scheme: 'thor-img', privileges: { standard: true, secure: true } }]);
app.commandLine.appendSwitch('disable-component-update'); app.commandLine.appendSwitch('lang', 'en-US'); // całość po angielsku, także napisy samej przeglądarki
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const DEF = { window: 10, gap: 60, gameDir: '', lootDir: '', hud: true, tags: true, opacity: 0.8, scale: 1, floats: true, tagsIncoming: true, sound: true, volume: 0.5, alerts: { tackle: true, jam: true, neut: true, ammo: true, cap: true, spike: true, kill: true, dscan: true, fight: true, cut: true, watch: true, camp: true }, gateBounds: null, pilotBounds: null, rollBounds: null, rollOpen: false, rollAway: false, rollMore: [], rollShut: [], chainBounds: null, chainOpen: false, rollMass: {}, farm: { on: true, cls: [1, 2, 3] }, roll: { code: '', fresh: true, log: [] }, gateAuto: true, gateMode: 'short', dest: 0, avoid: [], gateRecent: [], scout: true, scoutBounds: null, mapUrl: '', home: '', watch: [], follow: 'auto', dscan: true, killFeed: true, spike: 500, anchor: null, foes: null, hudBounds: null, display: 0, selected: 'auto', bounds: null };
const file = n => path.join(app.getPath('userData'), n);
const readJson = (n, d) => { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch { return d; } };
let S, saveT; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => fs.writeFileSync(file('settings.json'), JSON.stringify(S, null, 1)), 300); };
const rolls = new Map(); // okna Rolling: 'roll' jest zawsze, kolejne 'roll:2', 'roll:3'… mają własną dziurę w S.rollMore
let main, hud, tags, card, gate, pilot, chainw, gates, pilots, scout, tailer, replay = null, unlocked = { hud: false, tags: false, foes: false, scout: false, gate: false, pilot: false, roll: false, chain: false }, zones = { hud: [], tags: [], scout: [], gate: [], pilot: [], roll: [], chain: [] }, hold = { hud: false, tags: false, scout: false, gate: false, pilot: false, roll: false, chain: false }, passing = {}, drag = null, visible = true, auto = null, pins = {}, keysFailed = [], loot = { sessions: [], error: '' }, lootSig = '', prices = {};

const os = require('./os'), OS = process.platform, logs = () => os.logs(OS, app.getPath('home'), app.getPath('documents'));
const gameDir = () => S.gameDir || path.join(logs(), 'Gamelogs'); const lootDir = () => S.lootDir || path.join(logs(), 'Fleetlogs');
const web = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false };
const ui = f => path.join(__dirname, '..', 'ui', f);
const guard = w => { w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', e => e.preventDefault()); return w; };
let down = false; // THOR się zamyka: okna znikają jedno po drugim, a spóźnione odświeżenia nie mogą ich już dotykać
const alive = fn => (...a) => down ? undefined : fn(...a);
const push = (w, ch, d) => { if (w && !w.isDestroyed()) w.webContents.send('push:' + ch, d); };
const onScreen = b => b && screen.getAllDisplays().some(d => b.x < d.bounds.x + d.bounds.width - 60 && b.x + b.width > d.bounds.x + 60 && b.y >= d.bounds.y - 10 && b.y < d.bounds.y + d.bounds.height - 40);

const spot = {}, MINW = { scout: 240, gate: 300, pilot: 260, chain: 200 }, ROLLW = 240;
function overlay(opts, f, how) {
  const w = guard(new BrowserWindow({ frame: false, transparent: true, hasShadow: false, skipTaskbar: true, show: false, focusable: false, alwaysOnTop: true, maximizable: false, minimizable: false, fullscreenable: false, backgroundColor: '#00000000', webPreferences: web, ...os.overlay(OS), ...opts }));
  os.onTop(OS, w); w.setIgnoreMouseEvents(true); w.loadFile(ui(f), how); return w;
}
function display() { return screen.getAllDisplays()[S.display] || screen.getPrimaryDisplay(); }
function makeWindows() {
  main = guard(new BrowserWindow({ width: 1240, height: 820, minWidth: 940, minHeight: 620, ...(onScreen(S.bounds) ? S.bounds : {}), backgroundColor: '#0d1114', titleBarStyle: 'hidden', ...(OS === 'darwin' ? { trafficLightPosition: { x: 14, y: 13 } } : {}), titleBarOverlay: { color: '#0d1114', symbolColor: '#87939a', height: 40 }, autoHideMenuBar: true, title: 'THOR', icon: ui('icon.png'), webPreferences: web }));
  main.loadFile(ui('index.html')); main.on('close', () => { S.bounds = main.getBounds(); fs.writeFileSync(file('settings.json'), JSON.stringify(S, null, 1)); }); main.on('closed', () => { down = true; app.quit(); });
  const b = display().bounds;
  if (COMBAT) hud = overlay({ width: 380, height: 230, minWidth: 320, minHeight: 170, x: b.x + 40, y: b.y + Math.round(b.height * 0.55), ...(onScreen(S.hudBounds) ? S.hudBounds : {}), resizable: false }, 'hud.html');
  if (COMBAT) tags = overlay({ x: b.x, y: b.y, width: b.width, height: b.height, resizable: false, enableLargerThanScreen: true }, 'tags.html');
  card = overlay({ width: 300, height: 110, minWidth: 240, minHeight: 40, x: b.x + 40, y: b.y + Math.round(b.height * 0.55) - 190, ...(onScreen(S.scoutBounds) ? S.scoutBounds : {}), resizable: false, focusable: true }, 'scout.html'); // pole na nick pilota potrzebuje klawiatury, każde inne kliknięcie od razu ją oddaje (winBlur)
  gate = overlay({ width: 380, height: 110, minWidth: 300, minHeight: 30, x: b.x + 360, y: b.y + Math.round(b.height * 0.55) - 190, ...(onScreen(S.gateBounds) ? S.gateBounds : {}), resizable: false, focusable: true }, 'gate.html');
  // To okno ma pole tekstowe, więc od początku może dostać klawiaturę (przełączanie focusable w locie psuło je na Windows). Mysz i kłódka działają jak w karcie scouta
  pilot = overlay({ width: 300, height: 90, minWidth: 260, minHeight: 30, x: b.x + 360, y: b.y + Math.round(b.height * 0.55) - 10, ...(onScreen(S.pilotBounds) ? S.pilotBounds : {}), resizable: false, focusable: true }, 'pilot.html');
  chainw = overlay({ width: 290, height: 120, minWidth: 200, minHeight: 30, x: b.x + b.width - 330, y: b.y + Math.round(b.height * 0.12), ...(onScreen(S.chainBounds) ? S.chainBounds : {}), resizable: false }, 'chain.html');
  // Zapamiętane położenie może pochodzić sprzed zmiany ekranu, więc każde okno od razu trafia na siatkę pikseli
  for (const [k, w] of Object.entries({ hud, scout: card, gate, pilot, chain: chainw })) if (w) spot[k] = place(w);
  addRoll('roll', { x: b.x + 760, y: b.y + Math.round(b.height * 0.55) - 190, ...(onScreen(S.rollBounds) ? S.rollBounds : {}) }); S.rollMore.forEach((r, i) => addRoll(r.k, { x: b.x + 760 + 40 * (i + 1), y: b.y + Math.round(b.height * 0.3) + 40 * i, ...(onScreen(r.bounds) ? r.bounds : {}) }));
  screen.on('display-metrics-changed', () => { if (!down) for (const p of Object.values(spot)) p.redo(); });
  for (const w of [card, gate, pilot, chainw, hud, tags]) if (w) w.once('ready-to-show', apply);
}
const place = w => new Place(w, w.getBounds(), r => screen.getDisplayMatching(r)), isRoll = k => k === 'roll' || k.startsWith('roll:'), rollShown = k => visible && !S.rollAway && (k !== 'roll' || S.rollOpen);
function addRoll(k, b) {
  const w = overlay({ width: 340, height: 120, minWidth: ROLLW, minHeight: 30, ...b, resizable: false, focusable: true }, 'roll.html', { query: { k } }); unlocked[k] = hold[k] = false; zones[k] = []; rolls.set(k, w); spot[k] = place(w); w.once('ready-to-show', apply); return w;
}
function dropRoll(k) { const w = rolls.get(k); if (drag && drag.k === k) drag = null; rolls.delete(k); for (const o of [spot, unlocked, hold, zones, passing]) delete o[k]; S.rollMore = S.rollMore.filter(r => r.k !== k); setImmediate(() => { if (!w.isDestroyed()) w.destroy(); }); }
function apply() {
  if (down || !card || [card, gate, pilot, ...rolls.values(), chainw, hud, tags].some(w => w && w.isDestroyed())) return;
  const show = (w, on) => on ? w.showInactive() : w.hide();
  if (tags) { const db = display().bounds, tb = tags.getBounds(); if (db.x !== tb.x || db.y !== tb.y || db.width !== tb.width || db.height !== tb.height) tags.setBounds(db); }
  for (const w of [hud, tags, card, gate, pilot, ...rolls.values(), chainw]) if (w) w.setAlwaysOnTop(true, 'screen-saver');
  if (COMBAT) { show(tags, (S.tags || S.tagsIncoming) && visible); show(hud, S.hud && visible); } show(card, S.scout && visible && (unlocked.scout || cardOn || !!scout.over())); if (COMBAT && hud.isVisible()) hud.moveTop(); if (card.isVisible()) card.moveTop(); if (gate.isVisible() !== (visible && gates.open)) { delete passing.gate; show(gate, visible && gates.open); } if (pilot.isVisible() !== (visible && pilots.open)) { delete passing.pilot; show(pilot, visible && pilots.open); } for (const [k, w] of rolls) if (w.isVisible() !== rollShown(k)) { delete passing[k]; show(w, rollShown(k)); } if (chainw.isVisible() !== (visible && S.chainOpen)) { delete passing.chain; show(chainw, visible && S.chainOpen); }
  const st = { settings: S, unlocked, visible, pins, keysFailed }; for (const w of [main, hud, tags, card, gate, pilot, ...rolls.values(), chainw]) push(w, 'state', { ...st, gateOpen: gates.open, rollOpen: rollsOn(), chainOpen: S.chainOpen });
}
function setLock(k, open) { unlocked[k] = open; if (!open) { hold[k in hold ? k : 'tags'] = false; if (drag && drag.k === k) drag = null; } apply(); }
// Okno Rolling rośnie w całości, razem z czcionką i przyciskami, więc każdy brzeg i róg zmienia skalę, a przeciwny brzeg stoi w miejscu
function grow(d, dx, dy) {
  const b = d.b, s = String(d.size), fx = (s.includes('e') ? dx : s.includes('w') ? -dx : 0) / b.width, fy = (s.includes('s') ? dy : s.includes('n') ? -dy : 0) / b.height, top = screen.getDisplayMatching(b).workArea.height, f = Math.min(1 + (Math.abs(fx) > Math.abs(fy) ? fx : fy), top / b.height), width = Math.round(Math.max(ROLLW, Math.min(1100, b.width * f))), height = Math.round(b.height * width / b.width);
  return { width, height, x: s.includes('w') ? b.x + b.width - width : b.x, y: s.includes('n') ? b.y + b.height - height : b.y };
}
// Nakładki przepuszczają kliknięcia do gry. Mysz łapią tylko nad kłódką, a po odblokowaniu także nad elementami do przesuwania.
function mouse() {
  if (down) return;
  const p = screen.getCursorScreenPoint();
  if (drag && (p.x !== drag.at.x || p.y !== drag.at.y)) { const d = drag, dx = p.x - d.p.x, dy = p.y - d.p.y; d.at = p; if (d.size && isRoll(d.k)) spot[d.k].set(grow(d, dx, dy)); else spot[d.k].set(!d.size ? { x: d.b.x + dx, y: d.b.y + dy } : d.k === 'hud' ? { width: Math.max(320, d.b.width + dx), height: Math.max(170, d.b.height + dy) } : { width: Math.max(MINW[d.k], d.b.width + dx) }); }
  for (const [k, w] of [['hud', hud], ['tags', tags], ['scout', card], ['gate', gate], ['pilot', pilot], ...rolls, ['chain', chainw]]) {
    if (!w) continue; if (w.isDestroyed()) return; const b = w.getBounds(), x = p.x - b.x, y = p.y - b.y;
    const on = hold[k] || (!!drag && drag.k === k) || zones[k].some(z => x >= z[0] && y >= z[1] && x <= z[0] + z[2] && y <= z[1] + z[3]);
    if (passing[k] !== !on) { passing[k] = !on; w.setIgnoreMouseEvents(!on); }
  }
}

function current() {
  if (replay) return replay.char;
  const list = [...tailer.chars.values()]; if (S.selected !== 'auto' && tailer.chars.has(S.selected)) return tailer.chars.get(S.selected);
  const best = list.sort((a, b) => (b.lastCombat || 0) - (a.lastCombat || 0) || b.lastEvent - a.lastEvent)[0];
  const cur = auto && tailer.chars.get(auto); // histereza: nie przełączaj, póki wybrana postać walczy
  if (best && (!cur || best.lastCombat - cur.lastCombat > 15000)) auto = best.id;
  return tailer.chars.get(auto) || best;
}
function tick() {
  if (down) return;
  try {
    if (replay) replay.tick(); tailer.tick(); if (!COMBAT) return; // logi walki dają tu tylko listę postaci z tego komputera
    const c = current(), now = replay ? replay.now() : tailer.now(); const snap = c ? c.snapshot(now) : null;
    if (snap) snap.replay = replay ? { speed: replay.speed, paused: replay.paused } : null;
    const live = tailer.now();
    push(main, 'tick', { snap, error: tailer.error, chars: [...tailer.chars.values()].map(x => { const r = x.rates(live); return { id: x.id, name: x.name, system: x.system, out: r.out, in: r.in, last: x.lastEvent, tackle: !!(x.status.tackle && live - x.status.tackle.t < 12000) }; }).sort((a, b) => a.name.localeCompare(b.name)), current: c && c.id, live });
    push(hud, 'tick', snap); push(tags, 'tick', snap);
  } catch (e) { console.error(e); }
}
function readLoot() {
  const d = lootDir(); let names; try { names = fs.readdirSync(d).filter(n => /^Loot.*\.txt$/i.test(n)); } catch { if (loot.error !== d) { loot = { sessions: [], error: d }; push(main, 'loot', loot); } return; }
  const st = names.map(n => { try { const s = fs.statSync(path.join(d, n)); return [n, s.size, s.mtimeMs]; } catch { return null; } }).filter(Boolean);
  const sig = JSON.stringify(st); if (sig === lootSig) return; const fresh = lootSig !== ''; lootSig = sig; const ex = [];
  for (const [n, , mt] of st) { try { const m = n.match(/(\d{4})\.(\d\d)\.(\d\d) (\d\d)\.(\d\d)\.(\d\d)/); ex.push({ file: n, time: m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : mt, rows: parseLoot(decode(fs.readFileSync(path.join(d, n)))) }); } catch { /* plik w trakcie zapisu */ lootSig = 'x'; } }
  loot = { sessions: buildSessions(ex), error: '', fresh }; push(main, 'loot', loot);
}
// Podgląd nakładki bez gry: odtwarza najnowszą większą walkę z logu
function preview() {
  const d = gameDir(); const names = fs.readdirSync(d).filter(n => NAME.test(n)).sort().reverse();
  for (const n of names) { const p = path.join(d, n); if (fs.statSync(p).size < 60000) continue; try { return new Replay(p, tailer.opts, 1); } catch { /* log bez walki, szukaj dalej */ } }
  throw new Error('No combat log found');
}
let memToken = '', lastClip = null, cardOn = false;
function mapToken() { if (memToken) return memToken; try { return memToken = safeStorage.decryptString(fs.readFileSync(file('map.token'))); } catch { return ''; } }
function keepToken(t) { memToken = t; if (!os.canKeep(OS, safeStorage)) return false; fs.writeFileSync(file('map.token'), safeStorage.encryptString(t)); return true; }
const cardNeeded = s => !!s.over || s.cut.length > 0 || s.sightings.length > 0 || s.fights.some(f => f.live && f.pinged);
let pilotAsk = 0; const pilotState = () => ({ ...pilots.state(), ask: pilotAsk }), pushPilot = () => { if (!pilots.open && unlocked.pilot) setLock('pilot', false); push(pilot, 'pilot', pilotState()); if ((pilots.open && visible) !== pilot.isVisible()) apply(); };
// Rollowanie: stan leży w ustawieniach, więc przeżywa zamknięcie THORa w połowie roboty
const rollCfg = k => k === 'roll' ? S.roll : S.rollMore.find(r => r.k === k), rollsOn = () => !S.rollAway && (S.rollOpen || S.rollMore.length > 0), rollJumps = r => r.log.filter(e => e.k === 'jump').length;
const rollState = (k = 'roll') => { const R = rollCfg(k), v = roll.view(R, S.rollMass), nm = v.hole && scout.hole(v.hole.code); return { ...v, hole: v.hole && { ...v.hole, cls: nm ? nm.to : '' }, open: rollShown(k), no: S.rollMore.length ? +(k.split(':')[1] || 1) : 0, more: rolls.size < 6, shut: S.rollShut.map((r, i) => ({ i, code: r.code, jumps: rollJumps(r) })), odd: !!(v.left && v.left.odd), can: R.log.length > 0, near: scout.statics() }; }, pushRoll = () => { for (const [k, w] of rolls) { if (!rollShown(k) && unlocked[k]) setLock(k, false); push(w, 'roll', rollState(k)); } if ([...rolls].some(([k, w]) => rollShown(k) !== w.isVisible())) apply(); };
const pushGate = () => { const s = gates.state(); push(gate, 'gate', s); if (!s.open && unlocked.gate) setLock('gate', false); if ((s.open && visible) !== gate.isVisible()) apply(); };
const scoutState = () => ({ ...scout.state(), mapUrl: S.mapUrl, hasToken: !!mapToken() });
const chainState = (s = scout.state()) => ({ chain: s.chain, loops: s.loops, home: s.home, me: (f => f && f.sys ? { name: f.name, sys: scout.sysName(f.sys), on: s.chain.some(r => r.id === f.sys) } : null)(scout.followed()), map: { set: s.map.set, ok: s.map.ok, error: s.map.error }, fights: s.fights.filter(f => f.live).map(f => f.sys) });
function pushScout() { if (!scout) return; const s = scoutState(); push(main, 'scout', s); push(card, 'scout', s); if (S.chainOpen) push(chainw, 'chain', chainState(s)); if (pilots && pilots.open) pushPilot(); if (rollsOn()) pushRoll(); if (cardNeeded(s) !== cardOn) { cardOn = cardNeeded(s); apply(); } }
// Schowek: czytamy tylko tekst, który gracz sam skopiował, i używamy go tylko wtedy, gdy wygląda jak d-scan
async function clip() { if (!S.dscan) { lastClip = null; return; } const t = String(await clipboard.readText()); // w Electronie 45 to Promise
  if (lastClip === null || t === lastClip) { lastClip = t; return; } lastClip = t; scout.clip(t).catch(e => console.error(e)); }
const csv = rows => '\uFEFF' + rows.map(r => r.map(v => { let s = String(v ?? ''); if (/^[=+@]/.test(s)) s = "'" + s; return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(';')).join('\r\n');

const H = {
  init: () => ({ combat: COMBAT, settings: S, unlocked, visible, pins, keysFailed, loot, prices: prices.map || {}, pricesAt: prices.at || 0, gameDir: gameDir(), lootDir: lootDir(), displays: screen.getAllDisplays().map((d, i) => `${i + 1}: ${d.size.width}×${d.size.height}`) }),
  set(p) { for (const k of Object.keys(p)) if (k in DEF) S[k] = p[k]; tailer.opts.window = S.window; tailer.opts.gap = S.gap; save(); apply(); scout.changed(); },
  lock: (k, open) => { if (k in unlocked) setLock(k, !!open); }, zones: (k, z) => { if (k in zones) zones[k] = z; }, hold: (k, v) => { if (k in hold) hold[k] = !!v; },
  hudDrag(on, size, k = 'hud') { if (on && unlocked[k] && spot[k]) { const p = screen.getCursorScreenPoint(), at = spot[k].win.getBounds(); Object.assign(spot[k].box, { x: at.x, y: at.y }); drag = { k, p, at: p, b: { ...spot[k].box }, size: typeof size === 'string' ? size.slice(0, 2) : !!size }; } else if (drag) { const at = { ...spot[drag.k].box }; if (drag.k.startsWith('roll:')) rollCfg(drag.k).bounds = at; else S[drag.k + 'Bounds'] = at; drag = null; save(); } },
  // Mapa: adres trafia do ustawień, token osobno i zaszyfrowany kontem Windows. Okna nigdy go nie dostają z powrotem.
  mapConnect({ url, token }) { const m = parseMapUrl(url), t = String(token || '').trim() || (S.mapUrl === url.trim() && mapToken()); if (!t) throw new Error('Paste the map API token too'); S.mapUrl = url.trim(); save(); const kept = keepToken(t); scout.connect({ ...m, token: t }); return kept; },
  mapForget() { memToken = ''; try { fs.unlinkSync(file('map.token')); } catch { /* nie było */ } scout.connect(null); },
  // Karta ma dokładnie tyle wysokości, ile zajmuje treść, żeby nie zasłaniać gry
  cardSize(h, k) { const w = spot[k || 'scout']; if (w) w.set({ height: Math.max(40, Math.min(isRoll(k || '') ? 2000 : k === 'chain' ? 700 : 400, Math.ceil(+h) || 40)) }); },
  async pasteScan() { const l = await scout.paste(await clipboard.readText()); await clipboard.writeText(l); return l; },
  // Nakładka z bramami: cel, tryb, omijane systemy (drugie kliknięcie zdejmuje)
  gate(p) {
    if (!p) return gates.state(); if ('open' in p) { gates.show(p.open); if (p.open) visible = true; } if (p.link) { const u = gates.link(); if (u) shell.openExternal(u); }
    if (p.dest) { S.dest = p.dest | 0; S.gateRecent = [S.dest, ...S.gateRecent.filter(x => x !== S.dest)].slice(0, 5); } if (p.mode) S.gateMode = p.mode === 'safe' ? 'safe' : 'short'; if (p.avoid) { const a = p.avoid | 0; S.avoid = S.avoid.includes(a) ? S.avoid.filter(x => x !== a) : [...S.avoid, a].slice(-50); } save(); gates.tick(); pushGate(); apply(); return gates.state();
  },
  suggest: q => suggest(q, S.gateRecent),
  // Sprawdzenie pilota: nick ze schowka (po kliknięciu) albo wpisany. Bez nicku okno czeka z aktywnym polem.
  async pilot(p) {
    if (!p) return pilotState(); if (p.link) { const c = pilots.cur; if (c && c.id) shell.openExternal('https://zkillboard.com/character/' + c.id + '/'); return; } if ('open' in p) { if (p.open) visible = true; pilots.show(p.open); return; }
    visible = true; if (!p.paste) { pilots.check(p.name); return; } const t = cleanName(await clipboard.readText()); if (t) { pilots.check(t); return; } pilotAsk = Date.now(); pilots.say('No name in the clipboard, type it below'); pilot.focus(); push(pilot, 'pilot', pilotState());
  },
  async roll(p) {
    const K = p && rolls.has(p.k) ? p.k : 'roll', own = p && !!p.k; if (!p || Object.keys(p).join() === 'k') return rollState(K); let R = rollCfg(K); const log = R.log, put = r => { if (K === 'roll') S.roll = r; else { Object.assign(rollCfg(K), r); } R = rollCfg(K); }, v = roll.view(R, S.rollMass), kind = id => v.kinds.find(x => x.id === id);
    // Pasek i karta włączają albo chowają wszystkie okna; krzyżyk zamyka tylko swoje, a zaczętą dziurę można potem podjąć z pustego okna
    if ('open' in p && !own) { S.rollOpen = !!p.open; S.rollAway = !p.open; if (p.open) visible = true; }
    if (own && p.open === false) { if (K === 'roll') S.rollOpen = false; else { if (rollJumps(R) && !v.closed) S.rollShut = [{ code: R.code, goal: R.goal, fresh: R.fresh, log: R.log }, ...S.rollShut].slice(0, 3); dropRoll(K); save(); apply(); pushRoll(); return null; } }
    if (p.more && rolls.size < 6) { let n = 2; while (rolls.has('roll:' + n)) n++; const k = 'roll:' + n, b = spot[K].box, a = screen.getDisplayMatching(b).workArea, x = b.x + b.width * 2 + 8 <= a.x + a.width ? b.x + b.width + 8 : b.x - b.width - 8 >= a.x ? b.x - b.width - 8 : b.x + 24, at = { x, y: x === b.x + 24 ? b.y + 24 : b.y, width: b.width }; S.rollMore = [...S.rollMore, { k, code: '', goal: R.goal, fresh: true, log: [], bounds: { ...at, height: 120 } }]; S.rollAway = false; addRoll(k, at); }
    if ('resume' in p && S.rollShut[p.resume]) { const r = S.rollShut[p.resume]; S.rollShut = S.rollShut.filter(x => x !== r); put(r); }
    if ('code' in p) { const h = roll.hole(p.code); if (!h) throw new Error(/^k162$/i.test(String(p.code).trim()) ? 'K162 is the back side, type the code from the other side' : 'No wormhole type with that code'); if (h.code !== R.code) put({ code: h.code, goal: R.goal, fresh: true, log: [] }); }
    if (p.goal) R.goal = p.goal === 'crit' ? 'crit' : 'roll';
    if (p.mass && roll.KINDS.includes(p.mass.id)) { const n = parseFloat(String(p.mass.v).replace(',', '.')), k = p.mass.mode === 'hot' ? 'hot' : 'cold', now = { ...roll.MASS[p.mass.id], ...S.rollMass[p.mass.id] }; if (!(n > 0 && n <= 2000)) throw new Error('Mass in thousands of tons, 1 to 2000'); now[k] = n; if (now.cold > now.hot) throw new Error('Cold cannot be heavier than hot'); S.rollMass = { ...S.rollMass, [p.mass.id]: now }; }
    if (p.jump && kind(p.jump) && v.hole && !v.closed) { const s = kind(p.jump), k = p.mode === 'hot' ? 'hot' : 'cold', far = p.dir !== 'back'; if (s.fits[k] && (far || s.out)) log.push({ k: 'jump', id: s.id, mode: k, mass: s[k], far }); }
    if ('stage' in p && [0, 1, 2].includes(p.stage)) log.push({ k: 'stage', v: p.stage }); if (p.closed && !v.closed) log.push({ k: 'closed' }); if ('fresh' in p) R.fresh = !!p.fresh; if (p.undo) log.pop(); if (p.reset) put({ code: R.code, goal: R.goal, fresh: true, log: [] }); if (R.log.length > 400) R.log = R.log.slice(-400);
    save(); apply(); pushRoll(); return rollState(K);
  },
  // Schemat chaina nad grą; „show” otwiera pełną kartę systemu w głównym oknie
  chainMap(p) {
    if (p && 'open' in p) { S.chainOpen = !!p.open; if (p.open) visible = true; else if (unlocked.chain) setLock('chain', false); save(); apply(); pushScout(); }
    if (p && p.show) { if (main.isMinimized()) main.restore(); main.show(); main.focus(); push(main, 'sys', p.show | 0); } return chainState();
  },
  winBlur(k) { const w = k === 'pilot' ? pilot : k === 'scout' ? card : rolls.get(k) || gate; if (w.isFocused()) w.blur(); }, // po wyborze celu klawiatura wraca do gry
  // Kliknięty ping otwiera szczegóły walki w głównym oknie
  openFight(key) { if (main.isMinimized()) main.restore(); main.show(); main.focus(); push(main, 'fight', String(key)); },
  related(id, t) { const d = new Date(+t); shell.openExternal(`https://zkillboard.com/related/${id | 0}/${d.toISOString().slice(0, 13).replace(/\D/g, '')}00/`); },
  async pasteSigs() { return scout.pasteSigs(await clipboard.readText()); },
  async report(id) { const t = scout.report(id | 0); await clipboard.writeText(t); return t; },
  async watchAdd(name) { const w = await scout.addWatch(name); S.watch = [...(S.watch || []).filter(x => x.id !== w.id), w].slice(-30); save(); scout.changed(); return S.watch; },
  watchSet(id, foe) { S.watch = (S.watch || []).flatMap(w => w.id !== id ? [w] : foe === null ? [] : [{ ...w, foe: !!foe }]); save(); scout.changed(); return S.watch; },
  note: (id, t) => scout.note(id | 0, t),
  credit(k) { const u = Object.hasOwn(CREDITS, k) && CREDITS[k]; if (u) shell.openExternal(u); }, scout: () => scoutState(), look: n => scout.look(n), peek: id => { scout.peekAt(id); return scoutState(); }, openKill: id => shell.openExternal('https://zkillboard.com/kill/' + (id | 0) + '/'), open(site, id) { id |= 0; const n = scout.sysName(id), j = /^J\d{6}$/.test(n), u = site === 'zkill' ? `https://zkillboard.com/system/${id}/` : site === 'apex' && j ? 'https://eveapex.com/wormholes/systems/' + n : site === 'anoikis' && j ? 'https://anoikis.info/?sys=' + n : ''; if (u) shell.openExternal(u); },
  visible() { visible = !visible; apply(); },
  // Każde okno ukrywa się osobno; włączenie okna przy ukrytych nakładkach pokazuje tylko to jedno
  win(k, on) { const all = COMBAT ? ['hud', 'tags', 'tagsIncoming', 'scout'] : ['scout']; if (!all.includes(k)) return; if (!visible) { visible = true; for (const x of all) S[x] = false; on = true; } S[k] = !!on; save(); if (!S.scout) setLock('scout', false); if (!S.hud) setLock('hud', false); if (!S.tags) setLock('tags', false); if (!S.tagsIncoming) setLock('foes', false); apply(); }, select(id) { replay = null; S.selected = id; save(); apply(); },
  pin(name, pos) { if (pos) pins[name] = pos; else delete pins[name]; apply(); },
  async dir(which) { const r = await dialog.showOpenDialog(main, { title: 'Choose folder', buttonLabel: 'Select folder', properties: ['openDirectory'], defaultPath: which === 'gameDir' ? gameDir() : lootDir() }); if (r.canceled) return null; S[which] = r.filePaths[0]; save(); if (which === 'gameDir') tailer.setDir(gameDir()); else lootSig = ''; return S[which]; },
  preview() { replay = preview(); return true; },
  replayCtl(p) { if (!replay) return; if (p.stop) replay = null; else { if (p.speed) replay.speed = p.speed; if (p.pause !== undefined) replay.paused = p.pause; } },
  fleet() { const c = [...tailer.chars.values()]; const seen = new Set(), out = []; for (const x of c) for (const e of x.fleet) { const k = [Math.round(e.t / 2000), e.kind, e.who, e.target, e.what].join('|'); if (!seen.has(k)) { seen.add(k); out.push(e); } } return out.sort((a, b) => b.t - a.t).slice(0, 400); },
  copy: t => clipboard.writeText(String(t)),
  async csv(name, rows) { const r = await dialog.showSaveDialog(main, { title: 'Save CSV', buttonLabel: 'Save', defaultPath: path.join(app.getPath('documents'), name), filters: [{ name: 'CSV', extensions: ['csv'] }] }); if (r.canceled) return false; fs.writeFileSync(r.filePath, csv(rows)); return true; },
  // Ceny, tylko po kliknięciu: publiczne, oficjalne API CCP (ESI), bez logowania
  async prices() {
    const names = [...new Set(loot.sessions.flatMap(s => s.totals.map(r => r.item)))]; if (!names.length) return {};
    const head = { 'User-Agent': 'THOR EVE companion', 'X-Compatibility-Date': '2025-08-26', 'Content-Type': 'application/json' }, B = process.env.OH_ESI || 'https://esi.evetech.net', ids = new Map();
    const get = async (u, o) => { const r = await safeFetch(B + u, { headers: head, ...o }); if (!r.ok) throw new Error('ESI returned ' + r.status); return r.json(); };
    for (let i = 0; i < names.length; i += 400) for (const t of (await get('/universe/ids/', { method: 'POST', body: JSON.stringify(names.slice(i, i + 400)) })).inventory_types || []) ids.set(t.id, t.name);
    const map = {}; for (const p of await get('/markets/prices/')) if (ids.has(p.type_id)) map[ids.get(p.type_id)] = p.average_price || p.adjusted_price || 0;
    prices = { at: Date.now(), map }; fs.writeFileSync(file('prices.json'), JSON.stringify(prices)); return map;
  },
};
app.whenReady().then(() => {
  S = { ...DEF, ...readJson('settings.json', {}) }; S.alerts = { ...DEF.alerts, ...S.alerts }; delete S.rollShips; if (!S.roll || !Array.isArray(S.roll.log) || S.roll.log.some(e => e.id && !roll.KINDS.includes(e.id))) S.roll = { ...DEF.roll, log: [] }; const good = r => r && typeof r.code === 'string' && Array.isArray(r.log); S.rollMore = (Array.isArray(S.rollMore) ? S.rollMore : []).filter(r => good(r) && /^roll:[2-9]$/.test(r.k)).slice(0, 5); S.rollShut = (Array.isArray(S.rollShut) ? S.rollShut : []).filter(good).slice(0, 3); if (S.scoutBounds && S.scoutBounds.height >= 190 && S.scoutBounds.width > 420) S.scoutBounds = { ...S.scoutBounds, width: 300, height: 110 };
  prices = readJson('prices.json', {});
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  for (const [k, fn] of Object.entries(H)) ipcMain.handle('api:' + k, (_e, ...a) => down ? null : fn(...a));
  tailer = new Tailer({ window: S.window, gap: S.gap }); tailer.setDir(gameDir());
  scout = new Scout({ fetch: safeFetch, dir: app.getPath('userData'), settings: () => S, chatDir: () => path.join(S.gameDir ? path.dirname(S.gameDir) : logs(), 'Chatlogs'), localChars: () => [...tailer.chars.values()], notify: alive(pushScout), alert: (kind, text) => { for (const w of [main, card]) push(w, 'scoutAlert', { kind, text, t: Date.now() }); } });
  pilots = new PilotCheck({ scout, settings: () => S, notify: alive(pushPilot) });
  gates = new GateCheck({ scout, settings: () => S, notify: alive(pushGate), alert: (kind, text) => push(main, 'scoutAlert', { kind, text, t: Date.now() }) });
  protocol.handle('thor-img', (h => r => h(r.url))(require('./images').images(safeFetch, file('images'), { 'User-Agent': 'THOR EVE companion' })));
  makeWindows(); const tk = mapToken(); if (S.mapUrl && tk) try { scout.connect({ ...parseMapUrl(S.mapUrl), token: tk }); } catch { /* zły adres: ustawienia pokażą puste połączenie */ }
  scout.live(); setInterval(() => { scout.tick().catch(e => console.error(e)); gates.tick(); }, 1000); setInterval(() => clip().catch(e => console.error(e)), 800);
  const keys = { 'Control+Shift+F9': () => { const o = !Object.values(unlocked).some(Boolean); for (const k in unlocked) setLock(k, o); }, 'Control+Shift+F10': () => { visible = !visible; apply(); }, 'Control+Shift+F11': pinCursor, 'Control+Shift+F12': () => { pins = {}; apply(); } };
  if (!COMBAT) for (const k of ['F11', 'F12']) delete keys['Control+Shift+' + k];
  for (const [k, fn] of Object.entries(keys)) if (!globalShortcut.register(k, fn)) keysFailed.push(k);
  setInterval(tick, 250); setInterval(mouse, 25); if (COMBAT) { setInterval(readLoot, 2000); readLoot(); } screen.on('display-metrics-changed', apply); screen.on('display-removed', apply);
  if (process.env.OH_TEST) require(process.env.OH_TEST)({ main, hud, tags, card, gate, pilot, rollw: rolls.get('roll'), rolls, chainw, gates, pilots, scout, H, setLock, mouse, pinCursor, S });
});
// Przypina znacznik ostatnio trafionego celu w miejscu kursora. Tylko czyta pozycję myszy.
function pinCursor() {
  const c = current(); if (!c) return; let n = ''; for (let i = c.recent.length - 1; i >= 0; i--) if (c.recent[i].dir === 'out' && c.recent[i].type !== 'rep') { n = c.recent[i].name; break; }
  if (!n) return; const p = screen.getCursorScreenPoint(), b = tags.getBounds(); push(tags, 'pinat', { name: n, x: p.x - b.x, y: p.y - b.y });
}
app.on('second-instance', () => { if (main && !down) { if (main.isMinimized()) main.restore(); main.focus(); } });
app.on('before-quit', () => { down = true; });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => app.quit());
