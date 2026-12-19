const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('lingyuDesktop', {
  isDesktop: true,
  openStudio: () => ipcRenderer.send('lingyu:open-studio'),
  setAlwaysOnTop: (flag) => ipcRenderer.send('lingyu:set-always-on-top', Boolean(flag)),
  hidePet: () => ipcRenderer.send('lingyu:hide-pet'),
  quitApp: () => ipcRenderer.send('lingyu:quit'),
  setPetSize: (w, h) => ipcRenderer.send('lingyu:set-size', { w, h }),
  onSwitchMode: (cb) => {
    const handler = (_ev, mode) => cb(mode);
    ipcRenderer.on('lingyu:switch-mode', handler);
    return () => ipcRenderer.removeListener('lingyu:switch-mode', handler);
  },
});
