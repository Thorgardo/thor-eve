'use strict';
// Cała aplikacja na zmyślonej mapie (test/mock.js), na każdym systemie: node test/app.js [ścieżka do spakowanego THORa]. zKillboard i ESI są prawdziwe, przez curl.
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process'), root = path.join(__dirname, '..'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'thor-')), B = 'http://127.0.0.1:8123', out = path.resolve(process.env.OH_OUT || path.join(T, 'shots')), app = process.argv[2];
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(path.join(T, 'ud'));
const env = { ...process.env, OH_SYSTEMS: fs.readFileSync(path.join(__dirname, 'systems.json'), 'utf8'), OH_OUT: out, OH_USERDATA: path.join(T, 'ud'), OH_FAST: '1', OH_IMG: B + '/img', OH_APEX: B + '/apex', OH_WHO: B + '/who', OH_DSCAN: B + '/ds', OH_ZKB: B + '/zk', OH_ESI: B + '/esi', OH_R2Z2: B, OH_TEST: path.join(__dirname, process.argv[3] || 'scout.js') };
const mock = spawn(process.execPath, [path.join(__dirname, 'mock.js')], { env, stdio: 'inherit' }), args = [...(app ? [] : [root]), ...(process.platform === 'linux' ? ['--no-sandbox', '--ozone-platform=x11'] : []), '--disable-gpu', ...(process.env.OH_SCALE ? ['--force-device-scale-factor=' + process.env.OH_SCALE] : [])], bin = app ? path.resolve(app) : require('electron');
for (const k of ['HTTPS_PROXY', 'HTTP_PROXY', 'https_proxy', 'http_proxy']) delete env[k];
setTimeout(() => {
  const x = process.platform === 'linux' && !process.env.DISPLAY, p = x ? spawn('xvfb-run', ['-a', '-s', '-screen 0 1600x1000x24', bin, ...args], { env }) : spawn(bin, args, { env }); let log = ''; const stop = setTimeout(() => { log += '\nFAIL over time, the test was cut off\n'; p.kill(); }, (+process.env.OH_LIMIT || 9) * 60e3);
  for (const s of [p.stdout, p.stderr]) s.on('data', d => { log += d; }); p.on('error', e => { log += '\nFAIL ' + e.message; });
  p.on('close', code => { clearTimeout(stop); mock.kill(); fs.writeFileSync(path.join(out, 'log.txt'), log); const l = log.split(/\r?\n/), bad = l.filter(s => s.startsWith('FAIL')).length, ok = l.filter(s => s.startsWith('OK')).length; l.forEach((s, i) => { if (s.startsWith('FAIL') || l.slice(Math.max(0, i - 2), i).some(q => q.startsWith('FAIL'))) console.log(s); }); console.log(`passed ${ok}, failed ${bad}, exit ${code}, screenshots in ${out}`); process.exit(bad || !ok || code ? 1 : 0); });
}, 1000);
