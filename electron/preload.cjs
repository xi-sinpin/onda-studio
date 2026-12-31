const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('ondaDesktop', {
  isElectron: true,
  platform: process.platform,
  version: '2.0.0',
});
