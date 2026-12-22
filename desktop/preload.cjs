const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('lingyuDesktop', {
  isDesktop: true,
  platform: process.platform,
  openStudio: () => ipcRenderer.send('lingyu:open-studio'),
  showPet: () => ipcRenderer.send('lingyu:show-pet'),
  hidePet: () => ipcRenderer.send('lingyu:hide-pet'),
  togglePet: () => ipcRenderer.send('lingyu:toggle-pet'),
  setAlwaysOnTop: (flag) => ipcRenderer.send('lingyu:set-always-on-top', Boolean(flag)),
  syncNow: () => ipcRenderer.invoke('lingyu:sync-now'),
  retryStartup: () => ipcRenderer.invoke('lingyu:retry-startup'),
  quitApp: () => ipcRenderer.send('lingyu:quit'),
  setPetSize: (w, h) => ipcRenderer.send('lingyu:set-size', { w, h }),
  onSwitchMode: (cb) => {
    const handler = (_ev, mode) => cb(mode);
    ipcRenderer.on('lingyu:switch-mode', handler);
    return () => ipcRenderer.removeListener('lingyu:switch-mode', handler);
  },
  onSyncDone: (cb) => {
    const handler = (_ev, info) => cb(info);
    ipcRenderer.on('lingyu:sync-done', handler);
    return () => ipcRenderer.removeListener('lingyu:sync-done', handler);
  },
});
