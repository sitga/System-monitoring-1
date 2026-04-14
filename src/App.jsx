const { useState, useEffect, useRef, useCallback, createContext, useContext } = React;

const ThemeContext = createContext();

const themes = {
    dark: {
        bg: '#1a1a2e',
        cardBg: '#16213e',
        text: '#ffffff',
        textSecondary: '#888888',
        gridLine: '#2a2a4a',
        border: '#333355'
    },
    light: {
        bg: '#f5f5f5',
        cardBg: '#ffffff',
        text: '#333333',
        textSecondary: '#666666',
        gridLine: '#e0e0e0',
        border: '#dddddd'
    }
};

const formatBytes = (bytes) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

const formatTime = (timestamp) => {
    const d = new Date(timestamp);
    return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
};

const drawRoundRect = (ctx, x, y, width, height, radii) => {
    const [tl, tr, br, bl] = Array.isArray(radii) ? radii : [radii, radii, radii, radii];
    ctx.beginPath();
    ctx.moveTo(x + tl, y);
    ctx.lineTo(x + width - tr, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + tr);
    ctx.lineTo(x + width, y + height - br);
    ctx.quadraticCurveTo(x + width, y + height, x + width - br, y + height);
    ctx.lineTo(x + bl, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - bl);
    ctx.lineTo(x, y + tl);
    ctx.quadraticCurveTo(x, y, x + tl, y);
    ctx.closePath();
};

const safeElectronAPI = {
    getSystemStats: async () => {
        if (window.electronAPI && window.electronAPI.getSystemStats) {
            try {
                return await window.electronAPI.getSystemStats();
            } catch (e) {
                console.warn('Using fallback data');
            }
        }
        return {
            cpu: 25 + Math.random() * 30,
            memory: { usage: 55 + Math.random() * 20, total: 17179869184, used: 9663676416, free: 7516192768 },
            disk: { usage: 65 + Math.random() * 15, total: 512000000000, used: 332800000000, free: 179200000000 },
            timestamp: Date.now()
        };
    },
    getCpuInfo: async () => {
        if (window.electronAPI && window.electronAPI.getCpuInfo) {
            try {
                return await window.electronAPI.getCpuInfo();
            } catch (e) {
                console.warn('Using fallback data');
            }
        }
        return { model: 'System Processor', cores: 8, speed: 3000 };
    },
    loadSettings: async () => {
        if (window.electronAPI && window.electronAPI.loadSettings) {
            try {
                return await window.electronAPI.loadSettings();
            } catch (e) {}
        }
        return {
            theme: 'dark',
            cpuLineColor: '#4fc3f7',
            memoryLineColor: '#ba68c8',
            diskLineColor: '#81c784',
            refreshInterval: 1000,
            chartType: 'line'
        };
    },
    saveSettings: async (settings) => {
        if (window.electronAPI && window.electronAPI.saveSettings) {
            try {
                return await window.electronAPI.saveSettings(settings);
            } catch (e) {}
        }
        return true;
    },
    openMiniWindow: async () => {
        if (window.electronAPI && window.electronAPI.openMiniWindow) {
            try {
                return await window.electronAPI.openMiniWindow();
            } catch (e) {}
        }
    },
    exportCSV: async (data) => {
        if (window.electronAPI && window.electronAPI.exportCSV) {
            try {
                return await window.electronAPI.exportCSV(data);
            } catch (e) {}
        }
        alert('数据已准备导出 (演示模式)');
        return { success: true };
    }
};

const HistoryLineChart = ({ data, width, height, color, timeRange, onTimeRangeChange }) => {
    const canvasRef = useRef(null);
    const isDragging = useRef(false);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || data.length < 2) return;
        
        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
        ctx.scale(dpr, dpr);

        const padding = { top: 20, right: 20, bottom: 50, left: 50 };
        const chartWidth = width - padding.left - padding.right;
        const chartHeight = height - padding.top - padding.bottom;

        ctx.clearRect(0, 0, width, height);

        ctx.strokeStyle = '#333';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padding.left, padding.top);
        ctx.lineTo(padding.left, height - padding.bottom);
        ctx.lineTo(width - padding.right, height - padding.bottom);
        ctx.stroke();

        for (let i = 0; i <= 4; i++) {
            const y = padding.top + (chartHeight / 4) * i;
            ctx.strokeStyle = '#2a2a4a60';
            ctx.beginPath();
            ctx.moveTo(padding.left, y);
            ctx.lineTo(width - padding.right, y);
            ctx.stroke();
            
            ctx.fillStyle = '#888';
            ctx.font = '10px sans-serif';
            ctx.textAlign = 'right';
            ctx.fillText((100 - i * 25) + '%', padding.left - 8, y + 3);
        }

        const startIdx = Math.floor(timeRange[0] * (data.length - 1));
        const endIdx = Math.ceil(timeRange[1] * (data.length - 1));
        const visibleData = data.slice(startIdx, endIdx + 1);

        if (visibleData.length > 1) {
            const gradient = ctx.createLinearGradient(0, padding.top, 0, height - padding.bottom);
            gradient.addColorStop(0, color + '60');
            gradient.addColorStop(1, color + '10');

            ctx.beginPath();
            ctx.moveTo(padding.left, height - padding.bottom);

            visibleData.forEach((point, i) => {
                const x = padding.left + (i / (visibleData.length - 1 || 1)) * chartWidth;
                const y = padding.top + (1 - point.value / 100) * chartHeight;
                if (i === 0) ctx.lineTo(x, y);
                else ctx.lineTo(x, y);
            });

            ctx.lineTo(padding.left + chartWidth, height - padding.bottom);
            ctx.closePath();
            ctx.fillStyle = gradient;
            ctx.fill();

            ctx.beginPath();
            visibleData.forEach((point, i) => {
                const x = padding.left + (i / (visibleData.length - 1 || 1)) * chartWidth;
                const y = padding.top + (1 - point.value / 100) * chartHeight;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            });
            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            ctx.stroke();
        }

        if (visibleData.length > 0) {
            const startTime = visibleData[0]?.timestamp || Date.now();
            const endTime = visibleData[visibleData.length - 1]?.timestamp || Date.now();
            ctx.fillStyle = '#888';
            ctx.font = '10px sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(formatTime(startTime), padding.left, height - 20);
            ctx.textAlign = 'right';
            ctx.fillText(formatTime(endTime), width - padding.right, height - 20);
        }

        const sliderY = height - padding.bottom + 15;
        const sliderWidth = chartWidth;
        const sliderHeight = 8;

        ctx.fillStyle = '#333';
        drawRoundRect(ctx, padding.left, sliderY, sliderWidth, sliderHeight, 4);
        ctx.fill();

        const handleX1 = padding.left + timeRange[0] * sliderWidth;
        const handleX2 = padding.left + timeRange[1] * sliderWidth;
        
        ctx.fillStyle = color;
        drawRoundRect(ctx, handleX1, sliderY - 2, handleX2 - handleX1, sliderHeight + 4, 4);
        ctx.fill();

        [handleX1, handleX2].forEach((x, idx) => {
            ctx.beginPath();
            ctx.arc(x, sliderY + sliderHeight / 2, 8, 0, Math.PI * 2);
            ctx.fillStyle = color;
            ctx.fill();
            ctx.beginPath();
            ctx.arc(x, sliderY + sliderHeight / 2, 5, 0, Math.PI * 2);
            ctx.fillStyle = '#1a1a2e';
            ctx.fill();
        });

    }, [data, width, height, color, timeRange]);

    const handleMouseDown = (e) => {
        isDragging.current = true;
        handleMouseMove(e);
    };

    const handleMouseMove = (e) => {
        if (!isDragging.current) return;
        const rect = canvasRef.current.getBoundingClientRect();
        const padding = { left: 50, right: 20, bottom: 50 };
        const sliderWidth = width - padding.left - padding.right;
        const x = e.clientX - rect.left - padding.left;
        const ratio = Math.max(0, Math.min(1, x / sliderWidth));

        const distToStart = Math.abs(ratio - timeRange[0]);
        const distToEnd = Math.abs(ratio - timeRange[1]);

        if (distToStart < distToEnd) {
            onTimeRangeChange([Math.min(ratio, timeRange[1] - 0.05), timeRange[1]]);
        } else {
            onTimeRangeChange([timeRange[0], Math.max(ratio, timeRange[0] + 0.05)]);
        }
    };

    const handleMouseUp = () => {
        isDragging.current = false;
    };

    return (
        <canvas 
            ref={canvasRef} 
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            style={{ cursor: 'pointer' }}
        />
    );
};

const BarChart = ({ data, width, height, color, theme }) => {
    const canvasRef = useRef(null);
    const animationRef = useRef(null);
    const currentValuesRef = useRef(data.map(() => 0));
    const colors = themes[theme];
    
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        
        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
        ctx.scale(dpr, dpr);
        
        const animate = () => {
            ctx.clearRect(0, 0, width, height);
            
            const padding = 20;
            const chartWidth = width - padding * 2;
            const chartHeight = height - padding * 2;
            const barCount = data.length;
            const barWidth = (chartWidth / barCount) * 0.6;
            const gap = (chartWidth / barCount) * 0.4;
            
            data.forEach((item, index) => {
                const targetValue = item.value;
                currentValuesRef.current[index] += (targetValue - currentValuesRef.current[index]) * 0.1;
                
                const barHeight = (currentValuesRef.current[index] / 100) * chartHeight;
                const x = padding + index * (barWidth + gap) + gap / 2;
                const y = height - padding - barHeight;
                
                const gradient = ctx.createLinearGradient(x, y, x, height - padding);
                gradient.addColorStop(0, color);
                gradient.addColorStop(1, color + '40');
                
                ctx.fillStyle = gradient;
                const radius = Math.min(4, barWidth / 2);
                drawRoundRect(ctx, x, y, barWidth, barHeight, [radius, radius, 0, 0]);
                ctx.fill();
                
                ctx.fillStyle = colors.textSecondary;
                ctx.font = '10px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(item.label, x + barWidth / 2, height - 5);
            });
            
            ctx.strokeStyle = colors.gridLine;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(padding, padding);
            ctx.lineTo(padding, height - padding);
            ctx.lineTo(width - padding, height - padding);
            ctx.stroke();
            
            for (let i = 0; i <= 4; i++) {
                const y = padding + (chartHeight / 4) * i;
                ctx.strokeStyle = colors.gridLine;
                ctx.beginPath();
                ctx.moveTo(padding - 5, y);
                ctx.lineTo(width - padding, y);
                ctx.stroke();
                
                ctx.fillStyle = colors.textSecondary;
                ctx.font = '10px sans-serif';
                ctx.textAlign = 'right';
                ctx.fillText((100 - i * 25) + '%', padding - 8, y + 3);
            }
            
            animationRef.current = requestAnimationFrame(animate);
        };
        
        animate();
        
        return () => {
            if (animationRef.current) cancelAnimationFrame(animationRef.current);
        };
    }, [data, width, height, color, theme]);
    
    return <canvas ref={canvasRef} />;
};

const LineChart = ({ data, width, height, color, theme }) => {
    const canvasRef = useRef(null);
    const animationRef = useRef(null);
    const dataHistoryRef = useRef([]);
    const maxDataPoints = 60;
    const colors = themes[theme];
    
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        
        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
        ctx.scale(dpr, dpr);
        
        if (data.length > 0) {
            const newPoint = data[data.length - 1];
            dataHistoryRef.current.push(newPoint.value);
            if (dataHistoryRef.current.length > maxDataPoints) {
                dataHistoryRef.current.shift();
            }
        }
        
        const animate = () => {
            ctx.clearRect(0, 0, width, height);
            
            const padding = { top: 20, right: 20, bottom: 30, left: 40 };
            const chartWidth = width - padding.left - padding.right;
            const chartHeight = height - padding.top - padding.bottom;
            
            ctx.strokeStyle = colors.gridLine;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(padding.left, padding.top);
            ctx.lineTo(padding.left, height - padding.bottom);
            ctx.lineTo(width - padding.right, height - padding.bottom);
            ctx.stroke();
            
            for (let i = 0; i <= 4; i++) {
                const y = padding.top + (chartHeight / 4) * i;
                ctx.strokeStyle = colors.gridLine;
                ctx.beginPath();
                ctx.moveTo(padding.left, y);
                ctx.lineTo(width - padding.right, y);
                ctx.stroke();
                
                ctx.fillStyle = colors.textSecondary;
                ctx.font = '10px sans-serif';
                ctx.textAlign = 'right';
                ctx.fillText((100 - i * 25) + '%', padding.left - 8, y + 3);
            }
            
            const history = dataHistoryRef.current;
            if (history.length > 1) {
                const gradient = ctx.createLinearGradient(0, padding.top, 0, height - padding.bottom);
                gradient.addColorStop(0, color + '60');
                gradient.addColorStop(1, color + '05');
                
                ctx.beginPath();
                ctx.moveTo(padding.left, height - padding.bottom);
                
                history.forEach((value, index) => {
                    const x = padding.left + (index / (maxDataPoints - 1)) * chartWidth;
                    const y = padding.top + (1 - value / 100) * chartHeight;
                    
                    if (index === 0) {
                        ctx.lineTo(x, y);
                    } else {
                        ctx.lineTo(x, y);
                    }
                });
                
                ctx.lineTo(padding.left + ((history.length - 1) / (maxDataPoints - 1)) * chartWidth, height - padding.bottom);
                ctx.closePath();
                ctx.fillStyle = gradient;
                ctx.fill();
                
                ctx.beginPath();
                history.forEach((value, index) => {
                    const x = padding.left + (index / (maxDataPoints - 1)) * chartWidth;
                    const y = padding.top + (1 - value / 100) * chartHeight;
                    if (index === 0) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                });
                ctx.strokeStyle = color;
                ctx.lineWidth = 2;
                ctx.stroke();
            }
            
            ctx.fillStyle = colors.textSecondary;
            ctx.font = '11px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('时间 (秒)', width / 2, height - 5);
            
            animationRef.current = requestAnimationFrame(animate);
        };
        
        animate();
        
        return () => {
            if (animationRef.current) cancelAnimationFrame(animationRef.current);
        };
    }, [data, width, height, color, theme]);
    
    return <canvas ref={canvasRef} />;
};

const CircularProgress = ({ value, size, strokeWidth, color, theme }) => {
    const canvasRef = useRef(null);
    const animationRef = useRef(null);
    const currentValueRef = useRef(0);
    const colors = themes[theme];
    
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        
        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        
        canvas.width = size * dpr;
        canvas.height = size * dpr;
        canvas.style.width = size + 'px';
        canvas.style.height = size + 'px';
        ctx.scale(dpr, dpr);
        
        const centerX = size / 2;
        const centerY = size / 2;
        const radius = (size - strokeWidth) / 2;
        
        const animate = () => {
            currentValueRef.current += (value - currentValueRef.current) * 0.08;
            
            ctx.clearRect(0, 0, size, size);
            
            ctx.beginPath();
            ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
            ctx.strokeStyle = colors.gridLine;
            ctx.lineWidth = strokeWidth;
            ctx.stroke();
            
            const gradient = ctx.createLinearGradient(0, 0, size, size);
            gradient.addColorStop(0, color);
            gradient.addColorStop(1, color + 'aa');
            
            ctx.beginPath();
            ctx.arc(
                centerX, 
                centerY, 
                radius, 
                -Math.PI / 2, 
                -Math.PI / 2 + (currentValueRef.current / 100) * Math.PI * 2
            );
            ctx.strokeStyle = gradient;
            ctx.lineWidth = strokeWidth;
            ctx.lineCap = 'round';
            ctx.stroke();
            
            ctx.fillStyle = colors.text;
            ctx.font = 'bold 24px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(Math.round(currentValueRef.current) + '%', centerX, centerY);
            
            animationRef.current = requestAnimationFrame(animate);
        };
        
        animate();
        
        return () => {
            if (animationRef.current) cancelAnimationFrame(animationRef.current);
        };
    }, [value, size, strokeWidth, color, theme]);
    
    return <canvas ref={canvasRef} />;
};

const Card = ({ title, value, subtitle, children, customBg }) => {
    const { theme, colors } = useContext(ThemeContext);
    const bg = customBg || colors.cardBg;
    
    return (
        <div className="card" style={{ 
            background: bg,
            boxShadow: '0 4px 20px rgba(0,0,0,0.15)'
        }}>
            <div className="card-header">
                <h3 className="card-title" style={{ color: colors.text }}>{title}</h3>
                <div className="card-value" style={{ color: colors.text }}>{value}</div>
                {subtitle && <div className="card-subtitle" style={{ color: colors.textSecondary }}>{subtitle}</div>}
            </div>
            <div className="card-content">{children}</div>
        </div>
    );
};

const SettingsPanel = ({ settings, onSettingsChange, onClose }) => {
    const { theme, colors } = useContext(ThemeContext);

    return (
        <div className="settings-overlay" onClick={onClose}>
            <div className="settings-panel" onClick={e => e.stopPropagation()} style={{ 
                background: colors.cardBg, 
                color: colors.text,
                border: `1px solid ${colors.border}`
            }}>
                <div className="settings-header">
                    <h3>自定义设置</h3>
                    <button className="close-btn" onClick={onClose}>×</button>
                </div>
                
                <div className="setting-row">
                    <label>主题</label>
                    <select 
                        value={settings.theme} 
                        onChange={e => onSettingsChange({ theme: e.target.value })}
                        style={{ background: colors.bg, color: colors.text, border: `1px solid ${colors.border}` }}
                    >
                        <option value="dark">深色主题</option>
                        <option value="light">浅色主题</option>
                    </select>
                </div>

                <div className="setting-row">
                    <label>CPU 图表颜色</label>
                    <input 
                        type="color" 
                        value={settings.cpuLineColor}
                        onChange={e => onSettingsChange({ cpuLineColor: e.target.value })}
                    />
                </div>

                <div className="setting-row">
                    <label>内存图表颜色</label>
                    <input 
                        type="color" 
                        value={settings.memoryLineColor}
                        onChange={e => onSettingsChange({ memoryLineColor: e.target.value })}
                    />
                </div>

                <div className="setting-row">
                    <label>磁盘图表颜色</label>
                    <input 
                        type="color" 
                        value={settings.diskLineColor}
                        onChange={e => onSettingsChange({ diskLineColor: e.target.value })}
                    />
                </div>

                <div className="setting-row">
                    <label>图表类型</label>
                    <select 
                        value={settings.chartType}
                        onChange={e => onSettingsChange({ chartType: e.target.value })}
                        style={{ background: colors.bg, color: colors.text, border: `1px solid ${colors.border}` }}
                    >
                        <option value="line">折线图</option>
                        <option value="bar">条形图</option>
                    </select>
                </div>

                <div className="setting-row">
                    <label>刷新频率</label>
                    <select 
                        value={settings.refreshInterval}
                        onChange={e => onSettingsChange({ refreshInterval: parseInt(e.target.value) })}
                        style={{ background: colors.bg, color: colors.text, border: `1px solid ${colors.border}` }}
                    >
                        <option value={1000}>1 秒</option>
                        <option value={2000}>2 秒</option>
                        <option value={5000}>5 秒</option>
                    </select>
                </div>
            </div>
        </div>
    );
};

const App = () => {
    const [stats, setStats] = useState({
        cpu: 0,
        memory: { usage: 0, total: 0, used: 0, free: 0 },
        disk: { usage: 0, total: 0, used: 0, free: 0 }
    });
    const [historyData, setHistoryData] = useState([]);
    const [cpuInfo, setCpuInfo] = useState({ model: '加载中...', cores: 0 });
    const [isLoading, setIsLoading] = useState(true);
    const [showSettings, setShowSettings] = useState(false);
    const [settings, setSettings] = useState({
        theme: 'dark',
        cpuLineColor: '#4fc3f7',
        memoryLineColor: '#ba68c8',
        diskLineColor: '#81c784',
        refreshInterval: 1000,
        chartType: 'line'
    });
    const [timeRange, setTimeRange] = useState([0, 1]);
    const [showHistory, setShowHistory] = useState(false);

    const colors = themes[settings.theme];
    const maxHistoryPoints = 3600;

    useEffect(() => {
        safeElectronAPI.loadSettings().then(saved => {
            setSettings(prev => ({ ...prev, ...saved }));
        });
    }, []);

    const handleSettingsChange = useCallback(async (newSettings) => {
        setSettings(prev => {
            const updated = { ...prev, ...newSettings };
            safeElectronAPI.saveSettings(updated);
            return updated;
        });
    }, []);

    useEffect(() => {
        const fetchStats = async () => {
            try {
                const data = await safeElectronAPI.getSystemStats();
                setStats(data);
                setHistoryData(prev => {
                    const updated = [...prev, { 
                        cpu: data.cpu, 
                        memory: data.memory.usage, 
                        disk: data.disk.usage,
                        timestamp: data.timestamp
                    }];
                    if (updated.length > maxHistoryPoints) updated.shift();
                    return updated;
                });
                setIsLoading(false);
            } catch (error) {
                console.error('Failed to fetch stats:', error);
                setIsLoading(false);
            }
        };
        
        const fetchCpuInfo = async () => {
            try {
                const info = await safeElectronAPI.getCpuInfo();
                setCpuInfo(info);
            } catch (error) {
                console.error('Failed to fetch CPU info:', error);
            }
        };
        
        fetchCpuInfo();
        fetchStats();
        
        const interval = setInterval(fetchStats, settings.refreshInterval);
        return () => clearInterval(interval);
    }, [settings.refreshInterval]);

    const handleExportCSV = async () => {
        const startIdx = Math.floor(timeRange[0] * (historyData.length - 1));
        const endIdx = Math.ceil(timeRange[1] * (historyData.length - 1));
        const exportData = historyData.slice(startIdx, endIdx + 1);
        await safeElectronAPI.exportCSV(exportData);
        alert('数据已成功导出到桌面！');
    };

    const cpuBarData = [{ label: 'CPU', value: typeof stats.cpu === 'number' ? stats.cpu : stats.cpu.usage || 0 }];
    const memoryBarData = [{ label: 'RAM', value: stats.memory.usage }];
    const diskBarData = [{ label: 'Disk', value: stats.disk.usage }];

    const ChartComponent = settings.chartType === 'bar' ? BarChart : LineChart;

    if (isLoading) {
        return (
            <div className="app" style={{ background: colors.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '20px', minHeight: '100vh' }}>
                <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#4fc3f7' }}>系统监控面板</div>
                <div style={{ fontSize: '16px', color: '#888' }}>正在加载中...</div>
                <div style={{ width: '40px', height: '40px', border: '3px solid #333', borderTop: '3px solid #4fc3f7', borderRadius: '50%', animation: 'spin 1s linear infinite' }}></div>
                <style>{`
                    @keyframes spin {
                        0% { transform: rotate(0deg); }
                        100% { transform: rotate(360deg); }
                    }
                `}</style>
            </div>
        );
    }

    return (
        <ThemeContext.Provider value={{ theme: settings.theme, colors }}>
            <div className="app" style={{ background: colors.bg, color: colors.text }}>
                <header className="header" style={{ borderBottom: `1px solid ${colors.border}` }}>
                    <div>
                        <h1 className="header-title" style={{ color: colors.text }}>系统监控面板</h1>
                        <div className="header-info" style={{ color: colors.textSecondary }}>
                            <span>{cpuInfo.model}</span>
                            <span className="divider">|</span>
                            <span>{cpuInfo.cores} 核心</span>
                        </div>
                    </div>
                    <div className="header-actions">
                        <button className="btn" onClick={() => setShowHistory(!showHistory)}>
                            📊 {showHistory ? '隐藏回放' : '历史回放'}
                        </button>
                        <button className="btn" onClick={handleExportCSV}>
                            💾 导出数据
                        </button>
                        <button className="btn" onClick={() => safeElectronAPI.openMiniWindow()}>
                            📱 迷你窗口
                        </button>
                        <button className="btn" onClick={() => setShowSettings(true)}>
                            ⚙️ 设置
                        </button>
                    </div>
                </header>
                
                <main className="main">
                    {showHistory && (
                        <div className="history-panel" style={{ marginBottom: '20px' }}>
                            <Card title="历史数据回放 (可拖动时间轴)" value="">
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '20px' }}>
                                    <HistoryLineChart 
                                        data={historyData.map(d => ({ value: d.cpu, timestamp: d.timestamp }))}
                                        width={350} 
                                        height={180} 
                                        color={settings.cpuLineColor}
                                        timeRange={timeRange}
                                        onTimeRangeChange={setTimeRange}
                                    />
                                    <HistoryLineChart 
                                        data={historyData.map(d => ({ value: d.memory, timestamp: d.timestamp }))}
                                        width={350} 
                                        height={180} 
                                        color={settings.memoryLineColor}
                                        timeRange={timeRange}
                                        onTimeRangeChange={setTimeRange}
                                    />
                                    <HistoryLineChart 
                                        data={historyData.map(d => ({ value: d.disk, timestamp: d.timestamp }))}
                                        width={350} 
                                        height={180} 
                                        color={settings.diskLineColor}
                                        timeRange={timeRange}
                                        onTimeRangeChange={setTimeRange}
                                    />
                                </div>
                            </Card>
                        </div>
                    )}

                    <div className="grid">
                        <Card 
                            title="CPU 使用率" 
                            value={(typeof stats.cpu === 'number' ? stats.cpu : stats.cpu.usage || 0).toFixed(1) + '%'}
                        >
                            <div className="card-body">
                                <div className="chart-row">
                                    <CircularProgress 
                                        value={typeof stats.cpu === 'number' ? stats.cpu : stats.cpu.usage || 0} 
                                        size={120} 
                                        strokeWidth={10} 
                                        color={settings.cpuLineColor}
                                        theme={settings.theme}
                                    />
                                    <div className="bar-chart-container">
                                        <ChartComponent 
                                            data={cpuBarData} 
                                            width={200} 
                                            height={150} 
                                            color={settings.cpuLineColor}
                                            theme={settings.theme}
                                        />
                                    </div>
                                </div>
                                <div className="line-chart-container">
                                    <LineChart 
                                        data={historyData.slice(-60).map(d => ({ value: d.cpu, timestamp: d.timestamp }))} 
                                        width={380} 
                                        height={120} 
                                        color={settings.cpuLineColor}
                                        theme={settings.theme}
                                    />
                                </div>
                            </div>
                        </Card>
                        
                        <Card 
                            title="内存使用率" 
                            value={stats.memory.usage.toFixed(1) + '%'}
                            subtitle={`已用: ${formatBytes(stats.memory.used)} / 总计: ${formatBytes(stats.memory.total)}`}
                        >
                            <div className="card-body">
                                <div className="chart-row">
                                    <CircularProgress 
                                        value={stats.memory.usage} 
                                        size={120} 
                                        strokeWidth={10} 
                                        color={settings.memoryLineColor}
                                        theme={settings.theme}
                                    />
                                    <div className="bar-chart-container">
                                        <ChartComponent 
                                            data={memoryBarData} 
                                            width={200} 
                                            height={150} 
                                            color={settings.memoryLineColor}
                                            theme={settings.theme}
                                        />
                                    </div>
                                </div>
                                <div className="line-chart-container">
                                    <LineChart 
                                        data={historyData.slice(-60).map(d => ({ value: d.memory, timestamp: d.timestamp }))} 
                                        width={380} 
                                        height={120} 
                                        color={settings.memoryLineColor}
                                        theme={settings.theme}
                                    />
                                </div>
                            </div>
                        </Card>
                        
                        <Card 
                            title="磁盘使用率" 
                            value={stats.disk.usage.toFixed(1) + '%'}
                            subtitle={`已用: ${formatBytes(stats.disk.used)} / 总计: ${formatBytes(stats.disk.total)}`}
                        >
                            <div className="card-body">
                                <div className="chart-row">
                                    <CircularProgress 
                                        value={stats.disk.usage} 
                                        size={120} 
                                        strokeWidth={10} 
                                        color={settings.diskLineColor}
                                        theme={settings.theme}
                                    />
                                    <div className="bar-chart-container">
                                        <ChartComponent 
                                            data={diskBarData} 
                                            width={200} 
                                            height={150} 
                                            color={settings.diskLineColor}
                                            theme={settings.theme}
                                        />
                                    </div>
                                </div>
                                <div className="line-chart-container">
                                    <LineChart 
                                        data={historyData.slice(-60).map(d => ({ value: d.disk, timestamp: d.timestamp }))} 
                                        width={380} 
                                        height={120} 
                                        color={settings.diskLineColor}
                                        theme={settings.theme}
                                    />
                                </div>
                            </div>
                        </Card>
                    </div>
                </main>
                
                <footer className="footer" style={{ borderTop: `1px solid ${colors.border}`, color: colors.textSecondary }}>
                    <span>刷新间隔: {settings.refreshInterval / 1000}秒</span>
                    <span className="divider">|</span>
                    <span>历史数据: {historyData.length} 点 ({Math.round(historyData.length / 60)} 分钟)</span>
                    <span className="divider">|</span>
                    <span>图表类型: {settings.chartType === 'line' ? '折线图' : '条形图'}</span>
                    <span className="divider">|</span>
                    <span>主题: {settings.theme === 'dark' ? '深色' : '浅色'}</span>
                </footer>

                {showSettings && (
                    <SettingsPanel 
                        settings={settings} 
                        onSettingsChange={handleSettingsChange}
                        onClose={() => setShowSettings(false)}
                    />
                )}
            </div>
        </ThemeContext.Provider>
    );
};

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
