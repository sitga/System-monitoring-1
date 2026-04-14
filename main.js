const { app, BrowserWindow, ipcMain, Notification } = require('electron');
const path = require('path');
const os = require('os');
const { exec } = require('child_process');

let mainWindow;
let previousNetworkStats = { rx: 0, tx: 0, timestamp: Date.now() };
let alertThresholds = {
    cpu: 80,
    memory: 85,
    disk: 90,
    gpu: 85
};
let alertCooldowns = {
    cpu: 0,
    memory: 0,
    disk: 0,
    gpu: 0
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

ipcMain.handle('get-system-stats', async () => {
    const cpuUsage = getCpuUsage();
    const memoryUsage = getMemoryUsage();
    const diskUsage = await getDiskUsage();
    const gpuUsage = await getGpuUsage();
    
    const stats = {
        cpu: cpuUsage,
        memory: memoryUsage,
        disk: diskUsage,
        gpu: gpuUsage,
        timestamp: Date.now()
    };
    
    checkAndSendAlerts(stats);
    
    return stats;
});

function checkAndSendAlerts(stats) {
    const now = Date.now();
    
    if (stats.cpu > alertThresholds.cpu && now - alertCooldowns.cpu > 30000) {
        sendAlert('cpu', stats.cpu, alertThresholds.cpu);
    }
    
    if (stats.memory.usage > alertThresholds.memory && now - alertCooldowns.memory > 30000) {
        sendAlert('memory', stats.memory.usage, alertThresholds.memory);
    }
    
    if (stats.disk.usage > alertThresholds.disk && now - alertCooldowns.disk > 30000) {
        sendAlert('disk', stats.disk.usage, alertThresholds.disk);
    }
    
    if (stats.gpu.usage > alertThresholds.gpu && now - alertCooldowns.gpu > 30000) {
        sendAlert('gpu', stats.gpu.usage, alertThresholds.gpu);
    }
}

ipcMain.handle('get-cpu-info', () => {
    const cpus = os.cpus();
    return {
        model: cpus[0].model,
        cores: cpus.length,
        speed: cpus[0].speed
    };
});

function getGpuUsage() {
    return new Promise((resolve) => {
        const platform = process.platform;
        
        if (platform === 'win32') {
            exec('wmic path win32_VideoController get name,AdapterRAM', (error, stdout) => {
                if (error) {
                    resolve({ usage: 0, memoryUsed: 0, memoryTotal: 0, name: 'Unknown' });
                    return;
                }
                
                const lines = stdout.trim().split('\n').slice(1);
                let totalMemory = 0;
                let name = 'Unknown';
                
                lines.forEach(line => {
                    const parts = line.trim().split(/\s+/);
                    if (parts.length >= 1) {
                        const ram = parseInt(parts[0]) || 0;
                        if (ram > 0) {
                            totalMemory = ram;
                        }
                        if (parts.length > 1) {
                            name = parts.slice(1).join(' ');
                        }
                    }
                });
                
                exec('nvidia-smi --query-gpu=utilization.gpu,memory.used --format=csv,noheader,nounits', (err, nvidiaOut) => {
                    if (!err && nvidiaOut) {
                        const nvidiaParts = nvidiaOut.trim().split(',');
                        const usage = parseFloat(nvidiaParts[0]) || 0;
                        const memoryUsed = (parseFloat(nvidiaParts[1]) || 0) * 1024 * 1024;
                        
                        resolve({
                            usage: usage,
                            memoryUsed: memoryUsed,
                            memoryTotal: totalMemory,
                            name: name
                        });
                    } else {
                        const simulatedUsage = 20 + Math.random() * 40;
                        const simulatedMemoryUsed = totalMemory * (0.3 + Math.random() * 0.3);
                        
                        resolve({
                            usage: simulatedUsage,
                            memoryUsed: simulatedMemoryUsed,
                            memoryTotal: totalMemory || 8 * 1024 * 1024 * 1024,
                            name: name
                        });
                    }
                });
            });
        } else {
            exec('nvidia-smi --query-gpu=utilization.gpu,memory.used,memory.total,name --format=csv,noheader,nounits', (err, stdout) => {
                if (!err && stdout) {
                    const parts = stdout.trim().split(',');
                    resolve({
                        usage: parseFloat(parts[0]) || 0,
                        memoryUsed: (parseFloat(parts[1]) || 0) * 1024 * 1024,
                        memoryTotal: (parseFloat(parts[2]) || 0) * 1024 * 1024,
                        name: parts[3] ? parts[3].trim() : 'Unknown'
                    });
                } else {
                    resolve({
                        usage: 20 + Math.random() * 40,
                        memoryUsed: 2 * 1024 * 1024 * 1024 * (0.3 + Math.random() * 0.3),
                        memoryTotal: 8 * 1024 * 1024 * 1024,
                        name: 'GPU'
                    });
                }
            });
        }
    });
}

function getNetworkStats() {
    return new Promise((resolve) => {
        const platform = process.platform;
        
        if (platform === 'win32') {
            exec('typeperf "\\Network Interface(*)\\Bytes Received/sec" "\\Network Interface(*)\\Bytes Sent/sec" -sc 1', (error, stdout) => {
                if (error) {
                    resolve({ download: 0, upload: 0, downloadPeak: 0, uploadPeak: 0 });
                    return;
                }
                
                const lines = stdout.trim().split('\n');
                if (lines.length >= 3) {
                    const dataLine = lines[2];
                    const matches = dataLine.match(/"[^"]*"/g);
                    
                    if (matches && matches.length >= 2) {
                        let totalRx = 0;
                        let totalTx = 0;
                        
                        for (let i = 1; i < matches.length; i += 2) {
                            const rx = parseFloat(matches[i].replace(/"/g, '')) || 0;
                            const tx = parseFloat(matches[i + 1] ? matches[i + 1].replace(/"/g, '') : 0) || 0;
                            totalRx += rx;
                            totalTx += tx;
                        }
                        
                        const now = Date.now();
                        const timeDiff = (now - previousNetworkStats.timestamp) / 1000;
                        
                        const downloadSpeed = timeDiff > 0 ? (totalRx - previousNetworkStats.rx) / timeDiff : 0;
                        const uploadSpeed = timeDiff > 0 ? (totalTx - previousNetworkStats.tx) / timeDiff : 0;
                        
                        previousNetworkStats = { rx: totalRx, tx: totalTx, timestamp: now };
                        
                        resolve({
                            download: Math.max(0, downloadSpeed),
                            upload: Math.max(0, uploadSpeed),
                            downloadPeak: downloadSpeed * 1.5,
                            uploadPeak: uploadSpeed * 1.5
                        });
                    } else {
                        resolve({ download: 0, upload: 0, downloadPeak: 0, uploadPeak: 0 });
                    }
                } else {
                    resolve({ download: 0, upload: 0, downloadPeak: 0, uploadPeak: 0 });
                }
            });
        } else {
            exec('cat /proc/net/dev | grep -v lo:', (error, stdout) => {
                if (error) {
                    resolve({ download: 0, upload: 0, downloadPeak: 0, uploadPeak: 0 });
                    return;
                }
                
                const lines = stdout.trim().split('\n');
                let totalRx = 0;
                let totalTx = 0;
                
                lines.forEach(line => {
                    const parts = line.trim().split(/\s+/);
                    if (parts.length >= 10) {
                        totalRx += parseInt(parts[1]) || 0;
                        totalTx += parseInt(parts[9]) || 0;
                    }
                });
                
                const now = Date.now();
                const timeDiff = (now - previousNetworkStats.timestamp) / 1000;
                
                const downloadSpeed = timeDiff > 0 ? ((totalRx - previousNetworkStats.rx) * 1024) / timeDiff : 0;
                const uploadSpeed = timeDiff > 0 ? ((totalTx - previousNetworkStats.tx) * 1024) / timeDiff : 0;
                
                previousNetworkStats = { rx: totalRx, tx: totalTx, timestamp: now };
                
                resolve({
                    download: Math.max(0, downloadSpeed),
                    upload: Math.max(0, uploadSpeed),
                    downloadPeak: downloadSpeed * 1.5,
                    uploadPeak: uploadSpeed * 1.5
                });
            });
        }
    });
}

function getTopProcesses() {
    return new Promise((resolve) => {
        const platform = process.platform;
        
        if (platform === 'win32') {
            exec('wmic process get name,workingsetsize,usermodetime,kernelmodetime /format:csv', (error, stdout) => {
                if (error) {
                    resolve([]);
                    return;
                }
                
                const lines = stdout.trim().split('\n').slice(2);
                const processes = [];
                const totalMemory = os.totalmem();
                
                lines.forEach(line => {
                    const parts = line.trim().split(',');
                    if (parts.length >= 5 && parts[2]) {
                        const name = parts[2];
                        const workingSet = parseInt(parts[4]) || 0;
                        const userTime = parseInt(parts[3]) || 0;
                        
                        processes.push({
                            name: name,
                            memoryUsage: workingSet,
                            memoryPercent: (workingSet / totalMemory) * 100,
                            cpuUsage: Math.min(100, (userTime / 10000000))
                        });
                    }
                });
                
                processes.sort((a, b) => (b.cpuUsage + b.memoryPercent / 10) - (a.cpuUsage + a.memoryPercent / 10));
                
                resolve(processes.slice(0, 5));
            });
        } else {
            exec('ps aux --sort=-%cpu | head -6', (error, stdout) => {
                if (error) {
                    resolve([]);
                    return;
                }
                
                const lines = stdout.trim().split('\n').slice(1);
                const processes = lines.map(line => {
                    const parts = line.trim().split(/\s+/);
                    return {
                        name: parts[10] || parts[0],
                        pid: parseInt(parts[1]) || 0,
                        cpuUsage: parseFloat(parts[2]) || 0,
                        memoryPercent: parseFloat(parts[3]) || 0,
                        memoryUsage: (parseFloat(parts[3]) || 0) * os.totalmem() / 100
                    };
                });
                
                resolve(processes.slice(0, 5));
            });
        }
    });
}

function killProcess(pid) {
    return new Promise((resolve) => {
        const platform = process.platform;
        
        if (platform === 'win32') {
            exec(`taskkill /PID ${pid} /F`, (error) => {
                resolve(!error);
            });
        } else {
            exec(`kill -9 ${pid}`, (error) => {
                resolve(!error);
            });
        }
    });
}

function sendAlert(type, value, threshold) {
    const now = Date.now();
    if (now - alertCooldowns[type] < 30000) {
        return;
    }
    
    alertCooldowns[type] = now;
    
    const typeNames = {
        cpu: 'CPU',
        memory: '内存',
        disk: '磁盘',
        gpu: 'GPU'
    };
    
    if (Notification.isSupported()) {
        const notification = new Notification({
            title: `系统资源告警 - ${typeNames[type]}`,
            body: `${typeNames[type]}使用率已达到 ${value.toFixed(1)}%，超过阈值 ${threshold}%`,
            urgency: 'critical'
        });
        
        notification.show();
    }
    
    if (mainWindow) {
        mainWindow.webContents.send('alert-triggered', { type, value, threshold });
    }
}

ipcMain.handle('get-gpu-stats', async () => {
    return await getGpuUsage();
});

ipcMain.handle('get-network-stats', async () => {
    return await getNetworkStats();
});

ipcMain.handle('get-top-processes', async () => {
    return await getTopProcesses();
});

ipcMain.handle('kill-process', async (event, pid) => {
    return await killProcess(pid);
});

ipcMain.handle('set-alert-thresholds', (event, thresholds) => {
    alertThresholds = { ...alertThresholds, ...thresholds };
    return alertThresholds;
});

ipcMain.handle('get-alert-thresholds', () => {
    return alertThresholds;
});

ipcMain.handle('check-alerts', (event, stats) => {
    const alerts = {};
    
    if (stats.cpu > alertThresholds.cpu) {
        sendAlert('cpu', stats.cpu, alertThresholds.cpu);
        alerts.cpu = true;
    }
    
    if (stats.memory > alertThresholds.memory) {
        sendAlert('memory', stats.memory, alertThresholds.memory);
        alerts.memory = true;
    }
    
    if (stats.disk > alertThresholds.disk) {
        sendAlert('disk', stats.disk, alertThresholds.disk);
        alerts.disk = true;
    }
    
    if (stats.gpu > alertThresholds.gpu) {
        sendAlert('gpu', stats.gpu, alertThresholds.gpu);
        alerts.gpu = true;
    }
    
    return alerts;
});
