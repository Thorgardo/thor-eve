'use strict';
// Kolejka na hosta: jedno zapytanie naraz i minimalny odstęp, żeby nie obciążać cudzych serwerów
const wait = ms => new Promise(r => setTimeout(r, ms));
class HttpError extends Error { constructor(status, host) { super(`${host} returned ${status}`); this.status = status; } }
class Lane {
  constructor(fetchFn, gap, headers = {}) { this.fetch = fetchFn; this.gap = gap; this.headers = headers; this.jobs = []; this.busy = false; this.until = 0; }
  // first = true wskakuje przed resztę (system, w którym właśnie jest scout)
  json(url, opts = {}, first = false) { return new Promise((ok, no) => { this.jobs[first ? 'unshift' : 'push']({ url, opts, ok, no }); this.run(); }); }
  async run() {
    if (this.busy) return; this.busy = true;
    while (this.jobs.length) {
      const pause = this.until - Date.now(); if (pause > 0) await wait(pause);
      const j = this.jobs.shift(), host = new URL(j.url).host;
      try {
        const r = await this.fetch(j.url, { ...j.opts, headers: { ...this.headers, ...j.opts.headers }, signal: AbortSignal.timeout(30000) });
        if (r.status === 429 || r.status === 420) this.until = Date.now() + Math.min(300, +(r.headers.get('retry-after')) || 60) * 1000;
        if (!r.ok) throw new HttpError(r.status, host);
        j.ok(await r.json());
      } catch (e) { j.no(e); }
      this.until = Math.max(this.until, Date.now() + this.gap);
    }
    this.busy = false;
  }
}
module.exports = { Lane, HttpError, wait };
