const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('host', {
  writable: () => ipcRenderer.sendSync('writable'),
  load: name => ipcRenderer.sendSync('load', name),
  save: (name, data) => ipcRenderer.sendSync('save', name, data),
  windowed: () => ipcRenderer.send('windowed'),
  quit: () => ipcRenderer.send('quit'),
})
