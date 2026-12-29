'use strict';
// Do wersji 1.3.0 program nazywał się Overheat. Kopiujemy jego dane raz, stary folder zostaje nietknięty.
const fs = require('fs'), path = require('path');
function migrate(from, to) {
  if (!fs.existsSync(path.join(from, 'settings.json')) || fs.existsSync(path.join(to, 'settings.json'))) return false;
  fs.mkdirSync(to, { recursive: true });
  // "Local State" trzyma klucz, którym Windows odszyfrowuje token mapy, więc musi iść razem z nim i przed startem Chromium
  for (const n of ['Local State', 'map.token', 'prices.json', 'names.json', 'systems.json', 'kills', 'settings.json']) try { fs.cpSync(path.join(from, n), path.join(to, n), { recursive: true }); } catch { /* nie każdy plik istnieje */ }
  return true;
}
module.exports = { migrate };
