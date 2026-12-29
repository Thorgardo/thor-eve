'use strict';
// Zapasowe źródło pozycji: dziennik kanału Local, w którym gra sama zapisuje zmianę systemu. Tylko odczyt.
const fs = require('fs'), path = require('path');
const NAME = /^Local_(\d{8}_\d{6})_(\d+)\.txt$/;
const LINE = /\[ (\d{4})\.(\d\d)\.(\d\d) (\d\d):(\d\d):(\d\d) \] EVE System > .*?Local\s*[:：]\s*(.+?)\s*$/;
function lastSystem(text) {
  let r = null; for (const l of text.split(/\r?\n/)) { const m = LINE.exec(l); if (m) r = { system: m[7].replace(/\*$/, ''), t: Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) }; } return r;
}
class ChatLog {
  constructor() { this.files = new Map(); this.chars = new Map(); this.last = 0; }
  tick(dir) {
    if (Date.now() - this.last > 5000) {
      this.last = Date.now(); let names; try { names = fs.readdirSync(dir); } catch { return; }
      const best = new Map(); for (const n of names) { const m = NAME.exec(n); if (m && (!best.has(m[2]) || m[1] > best.get(m[2])[0])) best.set(m[2], [m[1], n]); }
      for (const [id, [, n]] of best) { const c = this.files.get(id); if (!c || c.name !== n) this.files.set(id, { name: n, path: path.join(dir, n), pos: 0 }); }
    }
    for (const [id, f] of this.files) {
      let fd; try { const st = fs.statSync(f.path); if (st.size <= f.pos || Date.now() - st.mtimeMs > 24 * 3600e3) continue; fd = fs.openSync(f.path, 'r'); } catch { continue; }
      try {
        const size = fs.fstatSync(fd).size, buf = Buffer.alloc((size - f.pos) & ~1); fs.readSync(fd, buf, 0, buf.length, f.pos);
        const text = buf.toString('utf16le'), cut = text.lastIndexOf('\n') + 1; f.pos += cut * 2;
        if (!f.char) { const m = text.match(/^\s*Listener:\s*(.+?)\s*$/m); f.char = m ? m[1] : id; }
        const r = lastSystem(text.slice(0, cut)); if (r) this.chars.set(id, { id, name: f.char, ...r });
      } finally { fs.closeSync(fd); }
    }
  }
}
module.exports = { ChatLog, lastSystem };
