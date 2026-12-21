'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  convert: (text) => ipcRenderer.invoke('convert', text),
  copy: (text) => ipcRenderer.invoke('copy', text),
  copyAndPaste: (text) => ipcRenderer.invoke('copy-and-paste', text),
  hide: () => ipcRenderer.send('hide-window'),
  onFocusInput: (fn) => ipcRenderer.on('focus-input', () => fn()),
  onConvertAndPaste: (fn) => ipcRenderer.on('convert-and-paste', () => fn()),
  platform: process.platform,
});
