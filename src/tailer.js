'use strict';
const fs = require('fs'), path = require('path');
const { parseLine, parseHeader } = require('./parser'); const { CharState } = require('./engine');
const NAME = /^(\d{8})_(\d{6})_(\d+)\.txt$/;

// Wyłącznie odczyt: pliki otwierane z flagą 'r', nic nie jest zapisywane w folderze gry.
class Tailer {
  constructor(opts) { this.opts = opts; this.dir = ''; this.chars = new Map(); this.files = new Map(); this.error = ''; this.skews = []; this.lastScan = 0; }
  setDir(d) { this.dir = d; this.chars.clear(); this.files.clear(); this.lastScan = 0; }
  scan() {
    this.lastScan = Date.now(); let names;
    try { names = fs.readdirSync(this.dir); this.error = ''; } catch { this.error = 'Folder not found: ' + this.dir; return; }
    const newest = new Map();
    for (const n of names) { const m = NAME.exec(n); if (m && (!newest.has(m[3]) || n > newest.get(m[3]))) newest.set(m[3], n); }
    for (const [id, n] of newest) {
      const cur = this.files.get(id); if (cur && cur.name === n) continue;
      const p = path.join(this.dir, n); let st; try { st = fs.statSync(p); } catch { continue; }
      if (Date.now() - st.mtimeMs > 24 * 3600e3) continue;
      this.files.set(id, { name: n, path: p, pos: 0, rest: Buffer.alloc(0), header: false, primed: false });
    }
  }
  read(id, f) {
    let fd; try { fd = fs.openSync(f.path, 'r'); } catch { return; }
    try {
      const size = fs.fstatSync(fd).size; if (size < f.pos) { f.pos = 0; f.rest = Buffer.alloc(0); }
      if (size === f.pos) { f.primed = true; return; }
      const buf = Buffer.alloc(size - f.pos), n = fs.readSync(fd, buf, 0, buf.length, f.pos); f.pos += n;
      const all = Buffer.concat([f.rest, buf.subarray(0, n)]), cut = all.lastIndexOf(10) + 1; // tylko pełne linie
      f.rest = Buffer.from(all.subarray(cut)); const text = all.toString('utf8', 0, cut);
      if (!f.header) {
        const h = parseHeader(text); if (!h) { if (all.length > 4000) f.header = true; else { f.pos = 0; f.rest = Buffer.alloc(0); } return; }
        f.header = true; const old = this.chars.get(id); const c = new CharState(id, h.name, this.opts);
        if (old) { c.system = old.system; c.fights = old.fights; c.fleet = old.fleet; c.bounties = old.bounties; }
        this.chars.set(id, c);
      }
      const c = this.chars.get(id); if (!c) return; let last = 0;
      for (const l of text.split(/\r?\n/)) { const e = parseLine(l); if (e) { c.ingest(e, f.primed); last = e.t; } }
      if (f.primed && last) { this.skews.push(Date.now() - last); if (this.skews.length > 30) this.skews.shift(); }
      f.primed = true;
    } finally { fs.closeSync(fd); }
  }
  tick() { if (Date.now() - this.lastScan > 3000) this.scan(); for (const [id, f] of this.files) this.read(id, f); }
  // Zegar serwera względem PC: najmniejsze opóźnienie zapisu z ostatnich linii
  now() { const s = this.skews.length ? Math.min(...this.skews) : 0; return Date.now() - (Math.abs(s) < 1500 || Math.abs(s) > 600e3 ? 0 : s); }
}

class Replay {
  constructor(file, opts, speed, fightIdx) {
    const text = fs.readFileSync(file, 'utf8'), h = parseHeader(text); if (!h) throw new Error('Not an EVE character log');
    this.events = []; for (const l of text.split(/\r?\n/)) { const e = parseLine(l); if (e) this.events.push(e); }
    const probe = new CharState('r', h.name, opts); for (const e of this.events) probe.ingest(e, false);
    if (!probe.fights.length) throw new Error('No combat in this log');
    const f = probe.fights[fightIdx ?? probe.fights.reduce((b, x, i, a) => x.out + x.in > a[b].out + a[b].in ? i : b, 0)];
    this.char = new CharState('replay', h.name, opts); this.speed = speed; this.t = f.start - 4000; this.end = this.events[this.events.length - 1].t; this.i = 0; this.real = Date.now(); this.paused = false;
    while (this.i < this.events.length && this.events[this.i].t < this.t) this.char.ingest(this.events[this.i++], false);
  }
  tick() { const r = Date.now(); if (!this.paused) this.t += (r - this.real) * this.speed; this.real = r; while (this.i < this.events.length && this.events[this.i].t <= this.t) this.char.ingest(this.events[this.i++], true); if (this.t > this.end + 20000) this.paused = true; }
  now() { return this.t; }
}

module.exports = { Tailer, Replay, NAME };
