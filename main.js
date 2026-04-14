const { app, BrowserWindow, ipcMain, dialog, screen } = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs');

let mainWindow;
let miniWindow;
let settings = {
    theme: 'dark',
    cardBgColor: '',
    cpuLineColor: '#4fc3f7',
    memoryLineColor: '#ba68c8',
    diskLineColor: '#81c784',
    refreshInterval: 1000,
    chartType: 'line'
};

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        minWidth: 900,
        minHeight: 600,
        backgroundColor: '#1a1a2e',
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.js')
        },
        titleBarStyle: 'hiddenInset',
        frame: process.platform === 'darwin' ? true : true
    });

    mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));
    
    mainWindow.webContents.openDevTools();
}

app.whenReady().then(() => {
    loadSettings();
    createWindow();
    
    setInterval(async () => {
        const cpuUsage = getCpuUsage();
        const memoryUsage = getMemoryUsage();
        const diskUsage = await getDiskUsage();
        broadcastStats({
            cpu: cpuUsage,
            memory: memoryUsage,
            disk: diskUsage,
            timestamp: Date.now()
        });
    }, 1000);
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
    }
});

const settingsPath = path.join(app.getPath('userData'), 'settings.json');

function loadSettings() {
    try {
        if (fs.existsSync(settingsPath)) {
            const data = fs.readFileSync(settingsPath, 'utf8');
            settings = { ...settings, ...JSON.parse(data) };
        }
    } catch (e) {
        console.log('Failed to load settings:', e);
    }
}

function saveSettings(newSettings) {
    try {
        settings = { ...settings, ...newSettings };
        fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
        return true;
    } catch (e) {
        console.log('Failed to save settings:', e);
        return false;
    }
}

function createMiniWindow() {
    if (miniWindow) {
        miniWindow.focus();
        return;
    }

    const { width, height } = screen.getPrimaryDisplay().workAreaSize;
    
    miniWindow = new BrowserWindow({
        width: 200,
        height: 120,
        x: width - 220,
        y: 50,
        alwaysOnTop: true,
        transparent: true,
        frame: false,
        resizable: false,
        backgroundColor: '#00000000',
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.js')
        }
    });

    miniWindow.loadFile(path.join(__dirname, 'src', 'mini.html'));
    
    miniWindow.on('closed', () => {
        miniWindow = null;
    });

    miniWindow.setAlwaysOnTop(true, 'screen-saver');
}

function broadcastStats(stats) {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('stats-update', stats);
    }
    if (miniWindow && !miniWindow.isDestroyed()) {
        miniWindow.webContents.send('stats-update', stats);
    }
}

let previousCpuInfo = os.cpus();

function getCpuUsage() {
    const cpus = os.cpus();
    let totalIdle = 0;
    let totalTick = 0;
    
    cpus.forEach((cpu, i) => {
        for (let type in cpu.times) {
            totalTick += cpu.times[type];
        }
        totalIdle += cpu.times.idle;
    });
    
    let prevTotalIdle = 0;
    let prevTotalTick = 0;
    previousCpuInfo.forEach((cpu, i) => {
        for (let type in cpu.times) {
            prevTotalTick += cpu.times[type];
        }
        prevTotalIdle += cpu.times.idle;
    });
    
    const idleDifference = totalIdle - prevTotalIdle;
    const totalDifference = totalTick - prevTotalTick;
    const usage = 100 - (100 * idleDifference / totalDifference);
    
    previousCpuInfo = cpus;
    
    return Math.max(0, Math.min(100, usage));
}

function getMemoryUsage() {
    const totalMemory = os.totalmem();
    const freeMemory = os.freemem();
    const usedMemory = totalMemory - freeMemory;
    const usage = (usedMemory / totalMemory) * 100;
    
    return {
        usage: usage,
        total: totalMemory,
        used: usedMemory,
        free: freeMemory
    };
}

function getDiskUsage() {
    const platform = process.platform;
    
    return new Promise((resolve) => {
        const { exec } = require('child_process');
        
        if (platform === 'win32') {
            exec('wmic logicaldisk get size,freespace,caption', (error, stdout) => {
                if (error) {
                    resolve({ usage: 0, total: 0, used: 0, free: 0 });
                    return;
                }
                
                const lines = stdout.trim().split('\n').slice(1);
                let totalSize = 0;
                let totalFree = 0;
                
                lines.forEach(line => {
                    const parts = line.trim().split(/\s+/);
                    if (parts.length >= 3) {
                        const free = parseInt(parts[0]) || 0;
                        const total = parseInt(parts[1]) || 0;
                        totalSize += total;
                        totalFree += free;
                    }
                });
                
                const totalUsed = totalSize - totalFree;
                const usage = totalSize > 0 ? (totalUsed / totalSize) * 100 : 0;
                
                resolve({
                    usage: usage,
                    total: totalSize,
                    used: totalUsed,
                    free: totalFree
                });
            });
        } else {
            exec('df -k /', (error, stdout) => {
                if (error) {
                    resolve({ usage: 0, total: 0, used: 0, free: 0 });
                    return;
                }
                
                const lines = stdout.trim().split('\n');
                if (lines.length >= 2) {
                    const parts = lines[1].split(/\s+/);
                    const total = parseInt(parts[1]) * 1024;
                    const used = parseInt(parts[2]) * 1024;
                    const free = parseInt(parts[3]) * 1024;
                    const usage = (used / total) * 100;
                    
                    resolve({ usage, total, used, free });
                } else {
                    resolve({ usage: 0, total: 0, used: 0, free: 0 });
                }
            });
        }
    });
}

ipcMain.handle('get-system-stats', async () => {
    const cpuUsage = getCpuUsage();
    const memoryUsage = getMemoryUsage();
    const diskUsage = await getDiskUsage();
    
    return {
        cpu: cpuUsage,
        memory: memoryUsage,
        disk: diskUsage,
        timestamp: Date.now()
    };
});

ipcMain.handle('get-cpu-info', () => {
    const cpus = os.cpus();
    return {
        model: cpus[0].model,
        cores: cpus.length,
        speed: cpus[0].speed
    };
});

ipcMain.handle('load-settings', () => {
    return settings;
});

ipcMain.handle('save-settings', (_, newSettings) => {
    return saveSettings(newSettings);
});

ipcMain.handle('open-mini-window', () => {
    createMiniWindow();
    return true;
});

ipcMain.handle('close-mini-window', () => {
    if (miniWindow) {
        miniWindow.close();
        miniWindow = null;
    }
    return true;
});

ipcMain.handle('toggle-main-window', () => {
    if (mainWindow) {
        if (mainWindow.isMinimized()) {
            mainWindow.restore();
        }
        mainWindow.show();
        mainWindow.focus();
    }
    return true;
});

ipcMain.handle('export-csv', async (_, data) => {
    const desktopPath = app.getPath('desktop');
    const filePath = path.join(desktopPath, `system-monitor-${Date.now()}.csv`);
    
    try {
        const header = 'timestamp,cpu,memory,disk\n';
        const rows = data.map(d => `${d.timestamp},${d.cpu},${d.memory},${d.disk}\n`).join('');
        fs.writeFileSync(filePath, header + rows);
        return { success: true, path: filePath };
    } catch (e) {
        return { success: false, error: e.message };
    }
});
