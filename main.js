const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs');

let mainWindow;
let miniWindow;
let isMiniMode = false;

// 历史数据存储 - 保存最近1小时的数据（3600秒）
const MAX_HISTORY_POINTS = 3600;
const historyData = {
    cpu: [],
    memory: [],
    disk: [],
    timestamps: []
};

// 配置文件路径
const configPath = path.join(app.getPath('userData'), 'config.json');

// 默认配置
const defaultConfig = {
    theme: 'dark',
    customColors: {
        cardBg: '#1a1a2e',
        cpuLine: '#4fc3f7',
        memoryLine: '#ba68c8',
        diskLine: '#81c784',
        cpuFill: '#4fc3f720',
        memoryFill: '#ba68c820',
        diskFill: '#81c78420'
    },
    chartType: 'line',
    refreshRate: 1000
};

// 读取配置
function loadConfig() {
    try {
        if (fs.existsSync(configPath)) {
            const data = fs.readFileSync(configPath, 'utf8');
            return { ...defaultConfig, ...JSON.parse(data) };
        }
    } catch (error) {
        console.error('Error loading config:', error);
    }
    return defaultConfig;
}

// 保存配置
function saveConfig(config) {
    try {
        fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
    } catch (error) {
        console.error('Error saving config:', error);
    }
}

let currentConfig = loadConfig();

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        minWidth: 900,
        minHeight: 600,
        backgroundColor: currentConfig.theme === 'dark' ? '#1a1a2e' : '#f5f5f5',
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.js')
        },
        titleBarStyle: 'hiddenInset',
        frame: true,
        show: !isMiniMode
    });

    mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));
    
    // mainWindow.webContents.openDevTools();
}

function createMiniWindow() {
    if (miniWindow) {
        miniWindow.focus();
        return;
    }

    miniWindow = new BrowserWindow({
        width: 280,
        height: 160,
        alwaysOnTop: true,
        skipTaskbar: false,
        resizable: false,
        maximizable: false,
        minimizable: false,
        backgroundColor: currentConfig.theme === 'dark' ? '#1a1a2e' : '#f5f5f5',
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.js')
        },
        frame: false,
        transparent: true,
        opacity: 0.95
    });

    miniWindow.loadFile(path.join(__dirname, 'src', 'mini.html'));

    miniWindow.on('closed', () => {
        miniWindow = null;
    });

    // 允许拖动窗口
    miniWindow.setMovable(true);
}

app.whenReady().then(createWindow);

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

// 添加历史数据
function addHistoryData(cpu, memory, disk) {
    const timestamp = Date.now();
    
    historyData.cpu.push(cpu);
    historyData.memory.push(memory);
    historyData.disk.push(disk);
    historyData.timestamps.push(timestamp);
    
    // 保持最多1小时的数据
    if (historyData.cpu.length > MAX_HISTORY_POINTS) {
        historyData.cpu.shift();
        historyData.memory.shift();
        historyData.disk.shift();
        historyData.timestamps.shift();
    }
}

ipcMain.handle('get-system-stats', async () => {
    const cpuUsage = getCpuUsage();
    const memoryUsage = getMemoryUsage();
    const diskUsage = await getDiskUsage();
    
    // 添加到历史数据
    addHistoryData(cpuUsage, memoryUsage.usage, diskUsage.usage);
    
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

// 获取历史数据
ipcMain.handle('get-history-data', (event, { startTime, endTime }) => {
    if (startTime && endTime) {
        const filtered = {
            cpu: [],
            memory: [],
            disk: [],
            timestamps: []
        };
        
        for (let i = 0; i < historyData.timestamps.length; i++) {
            const ts = historyData.timestamps[i];
            if (ts >= startTime && ts <= endTime) {
                filtered.cpu.push(historyData.cpu[i]);
                filtered.memory.push(historyData.memory[i]);
                filtered.disk.push(historyData.disk[i]);
                filtered.timestamps.push(ts);
            }
        }
        
        return filtered;
    }
    
    return historyData;
});

// 获取完整历史数据（用于回放）
ipcMain.handle('get-full-history', () => {
    return historyData;
});

// 主题和配置相关
ipcMain.handle('get-config', () => {
    return currentConfig;
});

ipcMain.handle('save-config', (event, config) => {
    currentConfig = { ...currentConfig, ...config };
    saveConfig(currentConfig);
    return currentConfig;
});

// 窗口控制
ipcMain.handle('toggle-mini-mode', () => {
    isMiniMode = !isMiniMode;
    
    if (isMiniMode) {
        if (mainWindow) {
            mainWindow.hide();
        }
        createMiniWindow();
    } else {
        if (miniWindow) {
            miniWindow.close();
            miniWindow = null;
        }
        if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
        } else {
            createWindow();
        }
    }
    
    return isMiniMode;
});

ipcMain.handle('close-mini-window', () => {
    if (miniWindow) {
        miniWindow.close();
        miniWindow = null;
    }
    if (mainWindow) {
        mainWindow.show();
        mainWindow.focus();
    }
    isMiniMode = false;
});

// 导出数据到CSV
ipcMain.handle('export-data', async (event, { startTime, endTime }) => {
    try {
        const { filePath } = await dialog.showSaveDialog(mainWindow, {
            defaultPath: path.join(app.getPath('desktop'), `monitor_data_${new Date().toISOString().slice(0, 10)}.csv`),
            filters: [
                { name: 'CSV Files', extensions: ['csv'] }
            ]
        });
        
        if (!filePath) {
            return { success: false, message: '用户取消' };
        }
        
        // 过滤数据
        let exportData = {
            cpu: [],
            memory: [],
            disk: [],
            timestamps: []
        };
        
        if (startTime && endTime) {
            for (let i = 0; i < historyData.timestamps.length; i++) {
                const ts = historyData.timestamps[i];
                if (ts >= startTime && ts <= endTime) {
                    exportData.cpu.push(historyData.cpu[i]);
                    exportData.memory.push(historyData.memory[i]);
                    exportData.disk.push(historyData.disk[i]);
                    exportData.timestamps.push(ts);
                }
            }
        } else {
            exportData = historyData;
        }
        
        // 生成CSV内容
        let csvContent = 'Time,CPU Usage (%),Memory Usage (%),Disk Usage (%)\n';
        
        for (let i = 0; i < exportData.timestamps.length; i++) {
            const date = new Date(exportData.timestamps[i]).toLocaleString();
            const cpu = exportData.cpu[i]?.toFixed(2) || '0';
            const memory = exportData.memory[i]?.toFixed(2) || '0';
            const disk = exportData.disk[i]?.toFixed(2) || '0';
            csvContent += `${date},${cpu},${memory},${disk}\n`;
        }
        
        fs.writeFileSync(filePath, csvContent, 'utf8');
        
        return { success: true, filePath, count: exportData.timestamps.length };
    } catch (error) {
        console.error('Export error:', error);
        return { success: false, message: error.message };
    }
});

// 获取桌面路径
ipcMain.handle('get-desktop-path', () => {
    return app.getPath('desktop');
});
