const { app, BrowserWindow, ipcMain, Notification } = require('electron');
const path = require('path');
const os = require('os');
const { exec } = require('child_process');
const { promisify } = require('util');

const execAsync = promisify(exec);

let mainWindow;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1400,
        height: 900,
        minWidth: 1000,
        minHeight: 700,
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
let previousNetworkStats = null;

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

async function getGPUUsage() {
    const platform = process.platform;
    
    try {
        if (platform === 'win32') {
            const { stdout } = await execAsync('wmic path win32_VideoController get name,AdapterRAM,LoadPercentage /value');
            const lines = stdout.trim().split('\n').filter(line => line.trim());
            
            let gpuInfo = {
                name: 'Unknown GPU',
                usage: 0,
                memoryTotal: 0,
                memoryUsed: 0,
                memoryFree: 0
            };
            
            lines.forEach(line => {
                if (line.includes('Name=')) {
                    gpuInfo.name = line.split('=')[1]?.trim() || 'Unknown GPU';
                }
                if (line.includes('LoadPercentage=')) {
                    gpuInfo.usage = parseInt(line.split('=')[1]) || 0;
                }
                if (line.includes('AdapterRAM=')) {
                    gpuInfo.memoryTotal = parseInt(line.split('=')[1]) || 0;
                }
            });
            
            try {
                const { stdout: nvidiaStdout } = await execAsync('nvidia-smi --query-gpu=utilization.gpu,memory.used,memory.total --format=csv,noheader,nounits');
                const nvidiaLines = nvidiaStdout.trim().split('\n');
                if (nvidiaLines.length > 0) {
                    const parts = nvidiaLines[0].split(',').map(s => s.trim());
                    gpuInfo.usage = parseInt(parts[0]) || gpuInfo.usage;
                    gpuInfo.memoryUsed = parseInt(parts[1]) * 1024 * 1024 || 0;
                    gpuInfo.memoryTotal = parseInt(parts[2]) * 1024 * 1024 || gpuInfo.memoryTotal;
                }
            } catch (e) {
            }
            
            gpuInfo.memoryFree = gpuInfo.memoryTotal - gpuInfo.memoryUsed;
            
            return gpuInfo;
        } else {
            try {
                const { stdout } = await execAsync('nvidia-smi --query-gpu=name,utilization.gpu,memory.used,memory.total --format=csv,noheader,nounits');
                const lines = stdout.trim().split('\n');
                if (lines.length > 0) {
                    const parts = lines[0].split(',').map(s => s.trim());
                    return {
                        name: parts[0] || 'NVIDIA GPU',
                        usage: parseInt(parts[1]) || 0,
                        memoryUsed: parseInt(parts[2]) * 1024 * 1024 || 0,
                        memoryTotal: parseInt(parts[3]) * 1024 * 1024 || 0,
                        memoryFree: (parseInt(parts[3]) - parseInt(parts[2])) * 1024 * 1024 || 0
                    };
                }
            } catch (e) {
            }
            
            return {
                name: 'GPU (No Data)',
                usage: 0,
                memoryTotal: 0,
                memoryUsed: 0,
                memoryFree: 0
            };
        }
    } catch (error) {
        return {
            name: 'GPU (Error)',
            usage: 0,
            memoryTotal: 0,
            memoryUsed: 0,
            memoryFree: 0
        };
    }
}

async function getNetworkStats() {
    const platform = process.platform;
    
    try {
        let currentStats = { rx: 0, tx: 0 };
        
        if (platform === 'win32') {
            try {
                const { stdout } = await execAsync('wmic path Win32_PerfRawData_Tcpip_NetworkInterface Get BytesReceivedPersec,BytesSentPersec /value');
                const lines = stdout.trim().split('\n').filter(line => line.trim());
                
                lines.forEach(line => {
                    if (line.includes('BytesReceivedPersec=')) {
                        currentStats.rx = parseInt(line.split('=')[1]) || 0;
                    }
                    if (line.includes('BytesSentPersec=')) {
                        currentStats.tx = parseInt(line.split('=')[1]) || 0;
                    }
                });
            } catch (e) {
                const interfaces = os.networkInterfaces();
                for (const name in interfaces) {
                    const iface = interfaces[name];
                    if (iface && iface.length > 0 && !iface[0].internal) {
                        break;
                    }
                }
            }
        } else {
            try {
                const { stdout } = await execAsync('cat /proc/net/dev');
                const lines = stdout.trim().split('\n').slice(2);
                
                lines.forEach(line => {
                    const parts = line.trim().split(/\s+/);
                    if (parts.length >= 9 && !parts[0].includes('lo')) {
                        currentStats.rx += parseInt(parts[1]) || 0;
                        currentStats.tx += parseInt(parts[9]) || 0;
                    }
                });
            } catch (e) {
            }
        }
        
        let speed = { upload: 0, download: 0 };
        
        if (previousNetworkStats) {
            const timeDiff = 1;
            speed.download = Math.max(0, (currentStats.rx - previousNetworkStats.rx) / timeDiff);
            speed.upload = Math.max(0, (currentStats.tx - previousNetworkStats.tx) / timeDiff);
        }
        
        previousNetworkStats = currentStats;
        
        return speed;
    } catch (error) {
        return { upload: 0, download: 0 };
    }
}

async function getTopProcesses() {
    const platform = process.platform;
    
    try {
        if (platform === 'win32') {
            const { stdout } = await execAsync('wmic process get Name,ProcessId,WorkingSetSize,PercentProcessorTime /value | findstr /V "^$"');
            const lines = stdout.trim().split('\n').filter(line => line.trim());
            
            let processes = [];
            let currentProcess = {};
            
            lines.forEach(line => {
                if (line.includes('Name=')) {
                    if (currentProcess.name) {
                        processes.push({ ...currentProcess });
                    }
                    currentProcess = {
                        name: line.split('=')[1]?.trim() || 'Unknown',
                        pid: 0,
                        memory: 0,
                        cpu: 0
                    };
                }
                if (line.includes('ProcessId=')) {
                    currentProcess.pid = parseInt(line.split('=')[1]) || 0;
                }
                if (line.includes('WorkingSetSize=')) {
                    currentProcess.memory = parseInt(line.split('=')[1]) || 0;
                }
                if (line.includes('PercentProcessorTime=')) {
                    currentProcess.cpu = parseFloat(line.split('=')[1]) || 0;
                }
            });
            
            if (currentProcess.name) {
                processes.push(currentProcess);
            }
            
            processes.sort((a, b) => (b.memory + b.cpu) - (a.memory + a.cpu));
            return processes.slice(0, 5);
        } else {
            try {
                const { stdout } = await execAsync("ps aux --sort=-%mem | head -6 | tail -5 | awk '{print $2, $3, $4, $11}'");
                const lines = stdout.trim().split('\n');
                
                return lines.map(line => {
                    const parts = line.trim().split(/\s+/);
                    return {
                        pid: parseInt(parts[0]) || 0,
                        cpu: parseFloat(parts[1]) || 0,
                        memory: parseFloat(parts[2]) || 0,
                        name: parts.slice(3).join(' ') || 'Unknown'
                    };
                });
            } catch (e) {
                return [];
            }
        }
    } catch (error) {
        return [];
    }
}

async function killProcess(pid) {
    const platform = process.platform;
    
    try {
        if (platform === 'win32') {
            await execAsync(`taskkill /F /PID ${pid}`);
        } else {
            await execAsync(`kill -9 ${pid}`);
        }
        return { success: true, message: `进程 ${pid} 已终止` };
    } catch (error) {
        return { success: false, message: error.message };
    }
}

function sendNotification(title, body) {
    if (Notification.isSupported()) {
        new Notification({
            title: title,
            body: body,
            icon: path.join(__dirname, 'assets', 'icon.png')
        }).show();
    }
}

ipcMain.handle('get-system-stats', async () => {
    const cpuUsage = getCpuUsage();
    const memoryUsage = getMemoryUsage();
    const diskUsage = await getDiskUsage();
    const gpuUsage = await getGPUUsage();
    const networkStats = await getNetworkStats();
    const topProcesses = await getTopProcesses();
    
    return {
        cpu: cpuUsage,
        memory: memoryUsage,
        disk: diskUsage,
        gpu: gpuUsage,
        network: networkStats,
        processes: topProcesses,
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

ipcMain.handle('kill-process', async (event, pid) => {
    return await killProcess(pid);
});

ipcMain.handle('send-notification', (event, title, body) => {
    sendNotification(title, body);
    return { success: true };
});
