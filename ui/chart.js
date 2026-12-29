// Wykres lustrzany: zadane w górę, otrzymane w dół, wspólna skala. Reps jako linia w dolnej połowie.
const fmt = n => { n = Math.round(n); return n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : String(n).replace(/\B(?=(\d{3})+$)/g, '\u202f'); };
const smooth = (a, w) => { let s = 0; const o = new Array(a.length); for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= w) s -= a[i - w]; o[i] = s / w; } return o; };
const nice = v => { const p = 10 ** Math.floor(Math.log10(Math.max(v, 1))); for (const m of [1, 1.5, 2, 3, 4, 5, 7.5, 10]) if (m * p >= v) return m * p; return 10 * p; };
const hms = t => new Date(t).toISOString().slice(11, 19);
class Butterfly {
  constructor(cv, { mini = false, tip = null } = {}) { this.cv = cv; this.mini = mini; this.tip = tip; this.hover = null; this.top = 0;
    if (tip) { cv.addEventListener('pointermove', e => { this.hover = e.offsetX; this.draw(); }); cv.addEventListener('pointerleave', () => { this.hover = null; this.draw(); }); }
    new ResizeObserver(() => this.draw()).observe(cv); }
  // series: surowe wartości co sekundę; skip: ile początkowych sekund służy tylko do wygładzenia
  set(series, w, t0, skip = 0) { const cutS = a => smooth(a, w).slice(skip); this.d = { out: cutS(series.out), in: cutS(series.in), rep: cutS(series.rep), t0: t0 + skip * 1000 }; this.draw(); }
  draw() {
    const { cv, d, mini } = this, W = cv.clientWidth, H = cv.clientHeight, r = devicePixelRatio || 1; if (!d || !W || !H) return;
    if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); }
    const g = cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H);
    const n = d.out.length, L = mini ? 0 : 46, B = mini ? 0 : 20, h = H - B, pw = W - L - 2;
    const mu = Math.max(20, ...d.out), md = Math.max(20, ...d.in, ...d.rep), max = nice(Math.max(mu, md)); const share = Math.min(.72, Math.max(.28, nice(mu) / (nice(mu) + nice(md))));
    const zero = Math.round(h * share), ppu = Math.min((zero - 6) / nice(mu), (h - zero - 6) / nice(md)); // jedna skala dla obu stron
    const X = i => L + i / Math.max(1, n - 1) * pw, Y = v => zero - v * ppu; const css = getComputedStyle(document.documentElement), C = k => css.getPropertyValue('--' + k).trim();
    g.font = '12px Saira, sans-serif'; g.lineWidth = 1;
    if (!mini) { const step = nice(max / 2.5); g.textAlign = 'right'; g.textBaseline = 'middle';
      for (let v = -Math.floor((h - zero) / ppu / step) * step; Y(v) > 4; v += step) { if (Y(v) > h - 2) continue; g.strokeStyle = v ? '#1a2125' : '#4a575e'; g.beginPath(); g.moveTo(L, Math.round(Y(v)) + .5); g.lineTo(W, Math.round(Y(v)) + .5); g.stroke(); g.fillStyle = '#87939a'; if (Y(v) > 8 && Y(v) < h - 6) g.fillText(fmt(Math.abs(v)), L - 8, Y(v)); }
      const every = [5, 10, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600].find(s => n / s <= pw / 90) || 7200; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      for (let i = 0; i < n; i++) if (Math.round((d.t0 + i * 1000) / 1000) % every === 0 && X(i) > L + 24 && X(i) < W - 26) g.fillText(hms(d.t0 + i * 1000), X(i), H - 4);
    } else { g.strokeStyle = '#4a575e'; g.beginPath(); g.moveTo(0, zero + .5); g.lineTo(W, zero + .5); g.stroke(); }
    const area = (a, s, c) => { g.beginPath(); g.moveTo(X(0), zero); a.forEach((v, i) => g.lineTo(X(i), Y(v * s))); g.lineTo(X(n - 1), zero); g.closePath(); g.globalAlpha = .13; g.fillStyle = c; g.fill(); g.globalAlpha = 1; line(a, s, c); };
    const line = (a, s, c) => { g.beginPath(); let on = false; a.forEach((v, i) => { if (v > 0 || (a[i - 1] > 0) || a[i + 1] > 0) { on ? g.lineTo(X(i), Y(v * s)) : g.moveTo(X(i), Y(v * s)); on = true; } else on = false; }); g.strokeStyle = c; g.lineWidth = mini ? 1.25 : 1.5; g.lineJoin = 'miter'; g.stroke(); };
    if (!mini) { g.strokeStyle = '#232b30'; g.beginPath(); for (let i = 0; i < n; i++) { const s = Math.round((d.t0 + i * 1000) / 1000); if (s % 10 === 0) { const x = Math.round(X(i)) + .5; g.moveTo(x, h - (s % 60 === 0 ? 7 : 3)); g.lineTo(x, h); } } g.stroke(); }
    area(d.out, 1, C('out')); area(d.in, -1, C('in')); line(d.rep, -1, C('rep'));
    if (this.tip) { const t = this.tip; if (this.hover === null || this.hover < L) { t.hidden = true; return; }
      const i = Math.max(0, Math.min(n - 1, Math.round((this.hover - L) / pw * (n - 1)))); g.strokeStyle = '#e9eceb88'; g.lineWidth = 1; g.beginPath(); g.moveTo(Math.round(X(i)) + .5, 0); g.lineTo(Math.round(X(i)) + .5, h); g.stroke();
      t.hidden = false; t.innerHTML = `<b>${hms(d.t0 + i * 1000)}</b><span><i class=k style="--c:var(--out)"></i>Dealt ${fmt(d.out[i])}/s</span><span><i class=k style="--c:var(--in)"></i>Taken ${fmt(d.in[i])}/s</span><span><i class=k style="--c:var(--rep)"></i>Reps ${fmt(d.rep[i])}/s</span>`;
      const x = X(i) + 12; t.style.left = (x + 170 > W ? X(i) - 172 : x) + 'px'; }
  }
}
