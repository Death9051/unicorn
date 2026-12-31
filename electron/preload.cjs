const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('native', {
  saveStatus: () => ipcRenderer.invoke('save:status'),
  read: (name) => ipcRenderer.invoke('save:read', name),
  write: (name, data) => ipcRenderer.invoke('save:write', name, data),
  remove: (name) => ipcRenderer.invoke('save:remove', name),
  setFullscreen: (on) => ipcRenderer.invoke('win:fullscreen', on),
  isFullscreen: () => ipcRenderer.invoke('win:isFullscreen'),
  quit: () => ipcRenderer.invoke('app:quit'),
});
