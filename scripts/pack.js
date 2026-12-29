'use strict';
// Paczki dla wszystkich systemów: node scripts/pack.js [win] [linux] [mac-arm64] [mac-x64], wynik w dist/. Podpis ad hoc dla Maca: codesign na macOS, gdzie indziej rcodesign (zmienna RCODESIGN).
const fs = require('fs'), path = require('path'), { execFileSync: run } = require('child_process'), root = path.join(__dirname, '..'), out = path.join(root, 'dist'), V = require('../package.json').version;
const ALL = { win: ['win32', 'x64'], linux: ['linux', 'x64'], 'mac-arm64': ['darwin', 'arm64'], 'mac-x64': ['darwin', 'x64'] }, want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(ALL), sh = (c, a, o) => run(c, a, { stdio: 'inherit', ...o });
// Tylko angielskie napisy Chromium, żeby język systemu nie miał wpływu na aplikację
const only = (dir, keep) => { if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (/\.(pak|lproj)$/.test(f) && !/^resources|^chrome_/.test(f) && !keep.includes(f)) fs.rmSync(path.join(dir, f), { recursive: true }); };
(async () => {
  const { packager } = await import('@electron/packager');
  for (const k of want) {
    const [platform, arch] = ALL[k], [dir] = await packager({ dir: root, name: 'THOR', platform, arch, out, overwrite: true, asar: true, icon: path.join(root, 'ui', platform === 'darwin' ? 'icon.icns' : 'icon.ico'), executableName: platform === 'linux' ? 'thor-bin' : undefined, ignore: [/^\/(test|dist|docs|scripts|shots|\.github|codemagic\.yaml)($|\/)/, /^\/ui\/icon\.icns$/], appBundleId: 'io.github.thorgardo.thor', appCategoryType: 'public.app-category.utilities', darwinDarkModeSupport: true, extendInfo: { NSDocumentsFolderUsageDescription: 'THOR reads the chat and game logs EVE writes in Documents/EVE.' } });
    for (const [a, b] of [['README.txt', 'README.txt'], ['LICENSE', 'LICENSE.THOR.txt']]) fs.copyFileSync(path.join(root, a), path.join(dir, b));
    if (platform === 'darwin') {
      const app = path.join(dir, 'THOR.app'); only(path.join(app, 'Contents/Resources'), ['en.lproj']); only(path.join(app, 'Contents/Frameworks/Electron Framework.framework/Versions/A/Resources'), ['en.lproj']);
      if (process.platform === 'darwin') sh('codesign', ['--force', '--deep', '--sign', '-', app]); else sh(process.env.RCODESIGN || 'rcodesign', ['sign', app]);
    } else only(path.join(dir, 'locales'), ['en-US.pak']);
    if (platform === 'linux') { fs.copyFileSync(path.join(__dirname, 'thor.sh'), path.join(dir, 'thor')); fs.chmodSync(path.join(dir, 'thor'), 0o755); fs.copyFileSync(path.join(root, 'ui', 'icon.png'), path.join(dir, 'thor.png')); }
    // Folder w środku zawsze nazywa się THOR; dowiązania na Macu muszą przetrwać pakowanie
    const box = path.join(out, 'box-' + k); fs.rmSync(box, { recursive: true, force: true }); fs.mkdirSync(box); fs.renameSync(dir, path.join(box, 'THOR'));
    const f = path.join(out, `THOR-${V}-${{ win: 'windows', linux: 'linux-x64' }[k] || k}.${platform === 'linux' ? 'tar.gz' : 'zip'}`); fs.rmSync(f, { force: true });
    if (platform === 'linux') sh('tar', ['--owner=0', '--group=0', '-czf', f, 'THOR'], { cwd: box }); else if (process.platform === 'win32') sh('tar', ['-a', '-cf', f, 'THOR'], { cwd: box }); else sh('zip', ['-qry', f, 'THOR'], { cwd: box }); console.log('OK', path.basename(f), Math.round(fs.statSync(f).size / 1e6) + ' MB');
  }
})().catch(e => { console.error(e); process.exit(1); });
