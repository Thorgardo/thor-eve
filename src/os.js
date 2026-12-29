'use strict';
// Różnice między systemami w jednym miejscu: gdzie EVE zapisuje logi, jak trzymać okna nad grą i czy da się zaszyfrować token
const fs = require('fs'), path = require('path');
const STEAM = ['.local/share/Steam', '.steam/steam', '.steam/root', '.var/app/com.valvesoftware.Steam/.local/share/Steam', 'snap/steam/common/.local/share/Steam'];
// Na Linuksie EVE działa przez Protona albo Wine, więc logi leżą w udawanym dysku C
function logDirs(os, home, documents) {
  const { join } = os === 'win32' ? path.win32 : path.posix, base = [join(documents, 'EVE', 'logs')]; if (os !== 'linux') return base;
  return [...STEAM.flatMap(s => ['Documents', 'My Documents'].map(d => join(home, s, 'steamapps/compatdata/8500/pfx/drive_c/users/steamuser', d, 'EVE/logs'))), ...base];
}
// Pierwszy istniejący folder; gdy nie ma żadnego, zwykłe Dokumenty. Inny wybiera się w Settings.
const logs = (os, home, documents, has = fs.existsSync) => { const l = logDirs(os, home, documents); return l.find(d => has(d)) || l[l.length - 1]; };
// macOS: panel nie zabiera grze pierwszego planu i może stać nad pełnym ekranem, a pierwsze kliknięcie od razu działa
const overlay = os => os === 'darwin' ? { type: 'panel', acceptFirstMouse: true } : {};
const onTop = (os, w) => { w.setAlwaysOnTop(true, 'screen-saver'); if (os === 'darwin') w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true }); };
// Linux bez portfela kluczy "szyfruje" stałym hasłem, które zna każdy, więc wtedy tokena nie zapisujemy
const canKeep = (os, safe) => safe.isEncryptionAvailable() && !(os === 'linux' && ['basic_text', 'unknown'].includes(safe.getSelectedStorageBackend()));
module.exports = { logDirs, logs, overlay, onTop, canKeep };
