const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    getSystemStats: () => ipcRenderer.invoke('get-system-stats'),
    getCpuInfo: () => ipcRenderer.invoke('get-cpu-info'),
    getGpuStats: () => ipcRenderer.invoke('get-gpu-stats'),
    getNetworkStats: () => ipcRenderer.invoke('get-network-stats'),
    getTopProcesses: () => ipcRenderer.invoke('get-top-processes'),
    killProcess: (pid) => ipcRenderer.invoke('kill-process', pid),
    setAlertThresholds: (thresholds) => ipcRenderer.invoke('set-alert-thresholds', thresholds),
    getAlertThresholds: () => ipcRenderer.invoke('get-alert-thresholds'),
    checkAlerts: (stats) => ipcRenderer.invoke('check-alerts', stats),
    onAlertTriggered: (callback) => {
        ipcRenderer.on('alert-triggered', (event, data) => callback(data));
    },
    removeAlertListener: () => {
        ipcRenderer.removeAllListeners('alert-triggered');
    }
});
