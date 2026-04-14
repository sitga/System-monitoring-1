const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    getSystemStats: () => ipcRenderer.invoke('get-system-stats'),
    getCpuInfo: () => ipcRenderer.invoke('get-cpu-info'),
    getHistoryData: (params) => ipcRenderer.invoke('get-history-data', params),
    getFullHistory: () => ipcRenderer.invoke('get-full-history'),
    getConfig: () => ipcRenderer.invoke('get-config'),
    saveConfig: (config) => ipcRenderer.invoke('save-config', config),
    toggleMiniMode: () => ipcRenderer.invoke('toggle-mini-mode'),
    closeMiniWindow: () => ipcRenderer.invoke('close-mini-window'),
    exportData: (params) => ipcRenderer.invoke('export-data', params),
    getDesktopPath: () => ipcRenderer.invoke('get-desktop-path')
});
