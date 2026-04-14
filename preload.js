const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    getSystemStats: () => ipcRenderer.invoke('get-system-stats'),
    getCpuInfo: () => ipcRenderer.invoke('get-cpu-info'),
    getFullStats: () => ipcRenderer.invoke('get-full-stats'),
    killProcess: (pid) => ipcRenderer.invoke('kill-process', pid),
    sendAlert: (message) => ipcRenderer.invoke('send-alert', message)
});
