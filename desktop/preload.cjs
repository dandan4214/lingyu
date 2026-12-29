const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('lingyuDesktop', {
  isDesktop: true,
  platform: process.platform,
  openStudio: () => ipcRenderer.send('lingyu:open-studio'),
  showPet: () => ipcRenderer.send('lingyu:show-pet'),
  hidePet: () => ipcRenderer.send('lingyu:hide-pet'),
  openPetCoach: () => ipcRenderer.send('lingyu:open-pet-coach'),
  onPetCoach: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('lingyu:pet-coach', handler);
    return () => ipcRenderer.removeListener('lingyu:pet-coach', handler);
  },
  togglePet: () => ipcRenderer.send('lingyu:toggle-pet'),
  setAlwaysOnTop: (flag) => ipcRenderer.send('lingyu:set-always-on-top', Boolean(flag)),
  setHideDockIcon: (flag) => ipcRenderer.send('lingyu:set-hide-dock-icon', Boolean(flag)),
  setPetStyle: (style) => ipcRenderer.send('lingyu:set-pet-style', style === 'mini' ? 'mini' : 'full'),
  setMiniHover: (hovered) => ipcRenderer.send('lingyu:set-mini-hover', Boolean(hovered)),
  startMiniDrag: () => ipcRenderer.send('lingyu:mini-drag-start'),
  moveMiniDrag: () => ipcRenderer.send('lingyu:mini-drag-move'),
  endMiniDrag: () => ipcRenderer.send('lingyu:mini-drag-end'),
  syncNow: () => ipcRenderer.invoke('lingyu:sync-now'),
  reauthorizeDevice: () => ipcRenderer.invoke('lingyu:reauthorize-device'),
  getRuntimeStatus: () => ipcRenderer.invoke('lingyu:runtime-status'),
  retryStartup: () => ipcRenderer.invoke('lingyu:retry-startup'),
  quitApp: () => ipcRenderer.send('lingyu:quit'),
  setPetSize: (w, h) => ipcRenderer.send('lingyu:set-size', { w, h }),
  onSwitchMode: (cb) => {
    const handler = (_ev, mode) => cb(mode);
    ipcRenderer.on('lingyu:switch-mode', handler);
    return () => ipcRenderer.removeListener('lingyu:switch-mode', handler);
  },
  onPetStyleChange: (cb) => {
    const handler = (_ev, style) => cb(style);
    ipcRenderer.on('lingyu:pet-style', handler);
    return () => ipcRenderer.removeListener('lingyu:pet-style', handler);
  },
  onMiniTooltipSide: (cb) => {
    const handler = (_ev, side) => cb(side);
    ipcRenderer.on('lingyu:mini-tooltip-side', handler);
    return () => ipcRenderer.removeListener('lingyu:mini-tooltip-side', handler);
  },
  onMiniTooltipLayout: (cb) => {
    const handler = (_ev, layout) => cb(layout);
    ipcRenderer.on('lingyu:mini-tooltip-layout', handler);
    return () => ipcRenderer.removeListener('lingyu:mini-tooltip-layout', handler);
  },
  onSyncDone: (cb) => {
    const handler = (_ev, info) => cb(info);
    ipcRenderer.on('lingyu:sync-done', handler);
    return () => ipcRenderer.removeListener('lingyu:sync-done', handler);
  },
});
