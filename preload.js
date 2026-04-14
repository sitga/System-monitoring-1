const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    getSystemStats: () => ipcRenderer.invoke('get-system-stats'),
    getCpuInfo: () => ipcRenderer.invoke('get-cpu-info'),
    getConfig: () => ipcRenderer.invoke('get-config'),
    saveConfig: (config) => ipcRenderer.invoke('save-config', config),
    createMiniWindow: () => ipcRenderer.invoke('create-mini-window'),
    closeMiniWindow: () => ipcRenderer.invoke('close-mini-window'),
    toggleMiniWindow: () => ipcRenderer.invoke('toggle-mini-window'),
    exportCSV: (data, timeRange) => ipcRenderer.invoke('export-csv', data, timeRange),
    showSaveDialog: (options) => ipcRenderer.invoke('show-save-dialog', options)
});
