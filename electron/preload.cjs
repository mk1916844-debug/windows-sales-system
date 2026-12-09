const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bunnDesktop', {
  isDesktop: true,
  getPrinters: () => ipcRenderer.invoke('pos:get-printers'),
  printReceipt: (options) => ipcRenderer.invoke('pos:print', options),
  printReceiptImage: (options) => ipcRenderer.invoke('pos:print-image', options),
  saveAutomaticBackup: (json) => ipcRenderer.invoke('pos:backup-save', json),
  listAutomaticBackups: () => ipcRenderer.invoke('pos:backup-list'),
  readAutomaticBackup: (fileName) => ipcRenderer.invoke('pos:backup-read', fileName),
  openAutomaticBackupFolder: () => ipcRenderer.invoke('pos:backup-open-folder'),
});
