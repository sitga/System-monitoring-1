const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    getSystemStats: () => ipcRenderer.invoke('get-system-stats'),
    getCpuInfo: () => ipcRenderer.invoke('get-cpu-info'),
    killProcess: (pid) => ipcRenderer.invoke('kill-process', pid),
    sendNotification: (title, body) => ipcRenderer.invoke('send-notification', title, body)
});
