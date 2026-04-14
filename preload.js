const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    getSystemStats: () => ipcRenderer.invoke('get-system-stats'),
    getCpuInfo: () => ipcRenderer.invoke('get-cpu-info'),
    loadSettings: () => ipcRenderer.invoke('load-settings'),
    saveSettings: (settings) => ipcRenderer.invoke('save-settings', settings),
    openMiniWindow: () => ipcRenderer.invoke('open-mini-window'),
    closeMiniWindow: () => ipcRenderer.invoke('close-mini-window'),
    toggleMainWindow: () => ipcRenderer.invoke('toggle-main-window'),
    exportCSV: (data) => ipcRenderer.invoke('export-csv', data),
    onStatsUpdate: (callback) => ipcRenderer.on('stats-update', (_, stats) => callback(stats))
});
