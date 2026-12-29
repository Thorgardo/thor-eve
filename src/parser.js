'use strict';
// Czysty parser linii gamelogu EVE. Nie dotyka gry, dostaje wyłącznie tekst.
const LINE = /^\[ (\d{4})\.(\d\d)\.(\d\d) (\d\d):(\d\d):(\d\d) \] \((\w+)\) (.*)$/;
const QUALITY = new Set(['Wrecks', 'Smashes', 'Penetrates', 'Hits', 'Glances Off', 'Grazes']);
const strip = s => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

// Pilot występuje w dwóch postaciach: "Nazwa[KORP](Okręt)" albo ciąg znaczników <font size=12>.
function entity(html) {
  if (/font size=12/.test(html)) {
    const bold = [...html.matchAll(/<b>([^<]+)<\/b>/g)].map(m => m[1].trim()).filter(Boolean);
    const text = strip(html);
    const corp = text.match(/\[([^\]]+)\](?!.*\[)/);
    if (bold.length) return { name: bold[0], ship: bold.length > 1 ? bold[bold.length - 1] : '', corp: corp ? corp[1] : '', player: true };
  }
  const text = strip(html);
  const m = text.match(/^(.+?)\[([^\]]*)\]\((.+)\)$/);
  if (m) return { name: m[1].trim(), corp: m[2], ship: m[3], player: true };
  return { name: text, ship: '', corp: '', player: false };
}

const num = s => parseInt(String(s).replace(/[^\d]/g, ''), 10) || 0;

function combat(b) {
  let m = b.match(/^<color=0xff(00ffff|cc0000)><b>(\d+)<\/b>.*?<b><color=0xffffffff>(.*)<\/b><font size=10><color=0x77ffffff>(.*)$/i);
  if (m) {
    const parts = strip(m[4]).replace(/^- /, '').split(' - ');
    let quality = '';
    if (QUALITY.has(parts[parts.length - 1])) quality = parts.pop();
    return { type: 'dmg', dir: m[1].toLowerCase() === '00ffff' ? 'out' : 'in', amount: +m[2], who: entity(m[3]), weapon: parts.join(' - '), quality };
  }
  m = b.match(/^<color=0x\w+><b>([-+]?)(\d+)(?: GJ)?<\/b><color=0x\w+><font size=10> (remote (?:shield boosted|armor repaired|hull repaired|capacitor transmitted) (?:to|by)|energy neutralized|energy drained (?:to|from)) <\/font><b><color=0xffffffff>(.*)<\/b><color=0x77ffffff><font size=10> - (.*?)<\/font>/i);
  if (m) {
    const who = entity(m[4]), amount = +m[2], weapon = strip(m[5]), k = m[3];
    if (/shield|armor|hull/.test(k)) return { type: 'rep', dir: / to$/.test(k) ? 'out' : 'in', layer: k.split(' ')[1], amount, who, weapon };
    if (/capacitor/.test(k)) return { type: 'cap', dir: / to$/.test(k) ? 'out' : 'in', amount, who, weapon };
    // neutralized: kolor rozróżnia kierunek; drained to = ktoś ciągnie z nas, from = my z niego
    const dir = /neutralized/.test(k) ? (/^<color=0xffe57f7f>/i.test(b) ? 'in' : 'out') : (/ to$/.test(k) ? 'in' : 'out');
    return { type: 'neut', dir, amount, who, weapon };
  }
  m = b.match(/^<color=0x\w+><b>Warp (scramble|disruption) attempt<\/b> <color=0x\w+><font size=10>from<\/font> <color=0xffffffff><b>(.*)<\/b> <color=0x77ffffff><font size=10>to <b><color=0xffffffff><\/font>(.*)$/i);
  if (m) {
    const src = entity(m[2]), dst = entity(m[3]);
    const onMe = /^you!?$/i.test(dst.name), byMe = /^you$/i.test(src.name);
    return { type: 'tackle', kind: m[1].toLowerCase(), src, dst, dir: onMe ? 'in' : byMe ? 'out' : 'other' };
  }
  if (/>jammed</.test(b)) {
    m = b.match(/by<\/font> <color=0xffffffff><b>(.*)<\/b>/);
    if (m && /You're/.test(b)) return { type: 'jam', dir: 'in', who: entity(m[1]) };
    return null;
  }
  const t = strip(b);
  m = t.match(/^Your (?:group of )?(.+?) misses (.+) completely(?: - (.*))?$/);
  if (m) return { type: 'miss', dir: 'out', who: entity(m[2]), weapon: m[3] || m[1] };
  m = t.match(/^(.+) misses you completely(?: - (.*))?$/);
  if (m) return { type: 'miss', dir: 'in', who: entity(m[1]), weapon: m[2] || '' };
  return null;
}

function notify(t) {
  let m = t.match(/^Loading the (.+) into the (.+); this will take approximately (\d+) seconds?/);
  if (m) return { type: 'reload', charge: m[1], module: m[2], seconds: +m[3] };
  m = t.match(/^(.+) has run out of charges/);
  if (m) return { type: 'empty', module: m[1] };
  m = t.match(/^(.+) deactivates as the item it was targeted at is no longer present/);
  if (m) return { type: 'gone', module: m[1] };
  m = t.match(/^Drones engaging (.+)$/);
  if (m) return { type: 'drones', target: m[1] };
  if (/capacitor has only/i.test(t)) return { type: 'lowcap', text: t };
  return null;
}

function parseLine(line) {
  const m = LINE.exec(line);
  if (!m) return null;
  const t = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  let e = null;
  if (m[7] === 'combat') e = combat(m[8]) || { type: 'unknown', raw: m[8] };
  else if (m[7] === 'notify') e = notify(strip(m[8]));
  else if (m[7] === 'bounty') { const a = strip(m[8]).match(/^(.+?) ISK/); if (a) e = { type: 'bounty', amount: num(a[1]) }; }
  else if (m[7] === 'None') {
    const s = strip(m[8]); const j = s.match(/^Jumping from (.+) to (.+)$/) || s.match(/^Undocking from (.+) to (.+) solar system/);
    if (j) e = { type: 'system', system: j[2] };
  }
  if (!e) return null;
  e.t = t;
  return e;
}

// Trzecia linia nagłówka: "  Listener: Imię" (etykieta zależy od języka klienta)
function parseHeader(text) {
  const l = text.replace(/^\uFEFF/, '').split(/\r?\n/).slice(0, 5);
  if (l.length < 4 || !/^-+$/.test(l[0])) return null;
  const n = l[2].match(/^\s+[^:：]+[:：]\s*(.+?)\s*$/);
  const d = l[3].match(/(\d{4})\.(\d\d)\.(\d\d) (\d\d):(\d\d):(\d\d)/);
  if (!n || /^\s*Session Started/.test(l[2])) return null;
  return { name: n[1], start: d ? Date.UTC(+d[1], d[2] - 1, +d[3], +d[4], +d[5], +d[6]) : 0 };
}
module.exports = { parseLine, parseHeader, entity, strip };
