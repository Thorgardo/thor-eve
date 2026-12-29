const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  call: (ch, ...a) => ipcRenderer.invoke('api:' + ch, ...a),
  on: (ch, fn) => ipcRenderer.on('push:' + ch, (_e, d) => fn(d)),
});
