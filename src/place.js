'use strict';
// Położenie nakładek bez drgań. Przy skalowaniu 125/150/175% Electron zaokrągla brzegi okna do całych pikseli, więc rozmiar zależał od pozycji i skakał o 1-2 px,
// a odczytany z powrotem narastał z każdym ruchem. Dlatego: rozmiar trzymamy sami (nigdy nie czytamy go z okna), a okno stawiamy tylko tam, gdzie punkty trafiają w całe piksele.
function step(scale) { for (let n = 1; n <= 10; n++) if (Math.abs(n * scale - Math.round(n * scale)) < 1e-3) return n; return 1; }
function snap(r, d) { const n = step(d.scaleFactor), at = (v, o) => o + Math.round((v - o) / n) * n, up = v => Math.ceil(v / n - 1e-9) * n; return { x: at(r.x, d.bounds.x), y: at(r.y, d.bounds.y), width: up(r.width), height: up(r.height) }; }
class Place {
  constructor(win, box, displayOf) { this.win = win; this.box = { ...box }; this.displayOf = displayOf; this.last = null; this.set({}); }
  set(p) { if (this.win.isDestroyed && this.win.isDestroyed()) return; Object.assign(this.box, p); const s = snap(this.box, this.displayOf(this.box)), l = this.last; if (l && l.x === s.x && l.y === s.y && l.width === s.width && l.height === s.height) return; this.last = s; this.win.setBounds(s); }
  redo() { this.last = null; this.set({}); }
}
module.exports = { Place, snap, step };
