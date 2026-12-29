// Prawdziwy kursor na nakładce Chain map: node test/app.js [THOR] mouse.js. Windows: user32 przez PowerShell, Linux: xdotool. Macowi trzeba by dać uprawnienia, więc tam nie działa.
const { spawn, execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), { screen } = require('electron'), B = 'http://127.0.0.1:8123', ids = JSON.parse(process.env.OH_SYSTEMS), wait = ms => new Promise(r => setTimeout(r, ms));
function cursor() {
  if (process.platform !== 'win32') { const x = (...a) => execFileSync('xdotool', a.map(String)); return { move: (a, b) => { const k = screen.getPrimaryDisplay().scaleFactor; x('mousemove', Math.round(a * k), Math.round(b * k)); }, down: () => x('mousedown', 1), up: () => x('mouseup', 1), end() {} }; }
  const p = spawn('powershell', ['-NoProfile', '-Command', '-'], { stdio: ['pipe', 'ignore', 'inherit'] }), say = s => p.stdin.write(s + '\n');
  say(`Add-Type -Namespace U -Name M -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, System.UIntPtr e);'`);
  return { move: (a, b) => { const q = screen.dipToScreenPoint({ x: a, y: b }); say(`[void][U.M]::SetCursorPos(${q.x},${q.y})`); }, down: () => say('[U.M]::mouse_event(2,0,0,0,[UIntPtr]::Zero)'), up: () => say('[U.M]::mouse_event(4,0,0,0,[UIntPtr]::Zero)'), end: () => p.stdin.end() };
}
module.exports = ({ main, card, chainw, scout, H, S }) => {
  const ok = (n, v) => console.log(v ? 'OK  ' : 'FAIL', n), C = c => chainw.webContents.executeJavaScript(c), M = c => main.webContents.executeJavaScript(c), m = cursor();
  for (const [n, w] of [['main', main], ['chain', chainw]]) w.webContents.on('console-message', e => console.log('[' + n + ']', e.message));
  const shot = async n => fs.writeFileSync(path.join(process.env.OH_OUT, n + '.png'), (await chainw.webContents.capturePage()).toPNG());
  (async () => {
    await wait(2500); H.set({ home: ids[0].name }); H.mapConnect({ url: B + '/demo', token: 'test-token' }); for (let i = 0; i < 40 && scout.state().chain.length < 5; i++) await wait(300); await H.chainMap({ open: true }); await wait(2500); m.move(5, 5); await wait(3000);
    console.log('skala', screen.getPrimaryDisplay().scaleFactor, JSON.stringify(screen.getPrimaryDisplay().bounds), 'okno', JSON.stringify(chainw.getBounds()));
    const at = async q => { const r = await C(`(r => [r.x + r.width / 2, r.y + r.height / 2])(document.querySelector('${q}').getBoundingClientRect())`), b = chainw.getBounds(); return [Math.round(b.x + r[0]), Math.round(b.y + r[1])]; };
    const click = async (q, hold = 70) => { const [a, b] = await at(q); m.move(a, b); await wait(250); const c = screen.getCursorScreenPoint(); if (Math.abs(c.x - a) + Math.abs(c.y - b) > 3) console.log('kursor nie tam', c, a, b); m.down(); await wait(hold); m.up(); await wait(350); }, picked = () => C("(document.querySelector('#d b') || {}).textContent || ''"), node = i => `#m .n[data-id="${scout.state().chain[i].id}"] .bx`, name = i => scout.state().chain[i].name;
    const round = async t => { let hit = 0; for (const i of [1, 2, 3, 0, 2, 3]) { await click(node(i), 120); if ((await picked()).startsWith(name(i))) hit++; } ok(`${t}: ${hit} z 6 kliknięć`, hit === 6); };
    await round('klik w system'); main.focus(); await wait(300); await round('gdy główne okno ma fokus');
    // Mapa i kille odświeżają się także między wciśnięciem a puszczeniem przycisku
    let k = 0; const busy = setInterval(() => { scout.map.connections[0].mass = ++k % 3; scout.notify(); }, 30); await round('gdy dane się odświeżają'); const h0 = scout.state().chain; await click('#d button', 120); ok('przycisk card w trakcie odświeżania', await M('pick') > 0 && h0.length > 0); await M('pickSys(0)'); clearInterval(busy);
    await click('#lock'); ok('kłódka', await C("document.body.classList.contains('open')")); await round('odblokowane'); const drag = async (q, dx, dy) => { const [a, b] = Array.isArray(q) ? q : await at(q); m.move(a, b); await wait(250); m.down(); await wait(250); for (let i = 1; i <= 8; i++) { m.move(a + Math.round(dx * i / 8), b + Math.round(dy * i / 8)); await wait(50); } await wait(200); m.up(); await wait(400); };
    const b0 = chainw.getBounds(); await drag('#nm', -80, 40); const b1 = chainw.getBounds(); ok(`przesuwanie ${b1.x - b0.x},${b1.y - b0.y}`, Math.abs(b1.x - b0.x + 80) < 5 && Math.abs(b1.y - b0.y - 40) < 5); await drag('#grip', 60, 0); const b2 = chainw.getBounds(); ok(`powiększanie ${b2.width - b1.width}`, Math.abs(b2.width - b1.width - 60) < 5); await click('#lock'); ok('zablokowane', !(await C("document.body.classList.contains('open')"))); await round('po przesunięciu i zablokowaniu'); await shot('mouse-chain');
    // Puste miejsce nakładki przepuszcza klik do okna pod spodem
    await M("window.under = 0; addEventListener('mousedown', () => { window.under++; }); 0"); const b = chainw.getBounds(); main.setPosition(b.x - 60, Math.max(0, b.y - 100)); main.focus(); await wait(500); m.move(b.x + 150, b.y + 13); await wait(250); m.down(); await wait(80); m.up(); await wait(300); ok('puste miejsce przepuszcza klik', await M('window.under') === 1);
    m.end(); require('electron').app.quit();
  })().catch(e => { console.log('FAIL', e.stack); process.exit(1); });
};
