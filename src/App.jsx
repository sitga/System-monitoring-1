const { useState, useEffect, useRef, useCallback } = React;

// 格式化字节
const formatBytes = (bytes) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

// 格式化时间
const formatTime = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
};

// 绘制圆角矩形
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

// 通用Canvas图表组件 - 支持折线图和条形图
const CanvasChart = ({ 
    data, 
    width, 
    height, 
    color, 
    fillColor,
    type = 'line',
    showGrid = true,
    showLabels = true,
    maxDataPoints = 60,
    theme = 'dark'
}) => {
    const canvasRef = useRef(null);
    const animationRef = useRef(null);
    const dataHistoryRef = useRef([]);
    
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
            
            const textColor = theme === 'dark' ? '#666' : '#888';
            const gridColor = theme === 'dark' ? '#2a2a4a' : '#e0e0e0';
            const axisColor = theme === 'dark' ? '#333' : '#ccc';
            
            // 绘制网格
            if (showGrid) {
                ctx.strokeStyle = axisColor;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(padding.left, padding.top);
                ctx.lineTo(padding.left, height - padding.bottom);
                ctx.lineTo(width - padding.right, height - padding.bottom);
                ctx.stroke();
                
                for (let i = 0; i <= 4; i++) {
                    const y = padding.top + (chartHeight / 4) * i;
                    ctx.strokeStyle = gridColor;
                    ctx.beginPath();
                    ctx.moveTo(padding.left, y);
                    ctx.lineTo(width - padding.right, y);
                    ctx.stroke();
                    
                    if (showLabels) {
                        ctx.fillStyle = textColor;
                        ctx.font = '10px sans-serif';
                        ctx.textAlign = 'right';
                        ctx.fillText((100 - i * 25) + '%', padding.left - 8, y + 3);
                    }
                }
            }
            
            const history = dataHistoryRef.current;
            
            if (type === 'line') {
                // 折线图
                if (history.length > 1) {
                    const gradient = ctx.createLinearGradient(0, padding.top, 0, height - padding.bottom);
                    gradient.addColorStop(0, fillColor || (color + '60'));
                    gradient.addColorStop(1, fillColor ? fillColor.slice(0, -2) + '05' : color + '05');
                    
                    ctx.beginPath();
                    ctx.moveTo(padding.left, height - padding.bottom);
                    
                    history.forEach((value, index) => {
                        const x = padding.left + (index / (maxDataPoints - 1)) * chartWidth;
                        const y = padding.top + (1 - value / 100) * chartHeight;
                        
                        if (index === 0) {
                            ctx.lineTo(x, y);
                        } else {
                            const prevX = padding.left + ((index - 1) / (maxDataPoints - 1)) * chartWidth;
                            const prevY = padding.top + (1 - history[index - 1] / 100) * chartHeight;
                            const cpX = (prevX + x) / 2;
                            ctx.bezierCurveTo(cpX, prevY, cpX, y, x, y);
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
                        
                        if (index === 0) {
                            ctx.moveTo(x, y);
                        } else {
                            const prevX = padding.left + ((index - 1) / (maxDataPoints - 1)) * chartWidth;
                            const prevY = padding.top + (1 - history[index - 1] / 100) * chartHeight;
                            const cpX = (prevX + x) / 2;
                            ctx.bezierCurveTo(cpX, prevY, cpX, y, x, y);
                        }
                    });
                    ctx.strokeStyle = color;
                    ctx.lineWidth = 2;
                    ctx.stroke();
                    
                    if (history.length > 0) {
                        const lastX = padding.left + ((history.length - 1) / (maxDataPoints - 1)) * chartWidth;
                        const lastY = padding.top + (1 - history[history.length - 1] / 100) * chartHeight;
                        
                        ctx.beginPath();
                        ctx.arc(lastX, lastY, 5, 0, Math.PI * 2);
                        ctx.fillStyle = color;
                        ctx.fill();
                        
                        ctx.beginPath();
                        ctx.arc(lastX, lastY, 3, 0, Math.PI * 2);
                        ctx.fillStyle = theme === 'dark' ? '#1a1a2e' : '#fff';
                        ctx.fill();
                    }
                }
            } else if (type === 'bar') {
                // 条形图
                const barCount = Math.min(history.length, maxDataPoints);
                const barWidth = (chartWidth / maxDataPoints) * 0.7;
                const gap = (chartWidth / maxDataPoints) * 0.3;
                
                history.forEach((value, index) => {
                    const barHeight = (value / 100) * chartHeight;
                    const x = padding.left + index * (barWidth + gap) + gap / 2;
                    const y = height - padding.bottom - barHeight;
                    
                    const gradient = ctx.createLinearGradient(x, y, x, height - padding.bottom);
                    gradient.addColorStop(0, color);
                    gradient.addColorStop(1, fillColor || (color + '40'));
                    
                    ctx.fillStyle = gradient;
                    const radius = Math.min(3, barWidth / 2);
                    drawRoundRect(ctx, x, y, barWidth, barHeight, [radius, radius, 0, 0]);
                    ctx.fill();
                });
            }
            
            if (showLabels) {
                ctx.fillStyle = textColor;
                ctx.font = '11px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText('时间 (秒)', width / 2, height - 5);
            }
            
            animationRef.current = requestAnimationFrame(animate);
        };
        
        animate();
        
        return () => {
            if (animationRef.current) {
                cancelAnimationFrame(animationRef.current);
            }
        };
    }, [data, width, height, color, fillColor, type, showGrid, showLabels, maxDataPoints, theme]);
    
    return <canvas ref={canvasRef} />;
};

// 条形图组件
const BarChart = ({ data, width, height, color, theme = 'dark' }) => {
    const canvasRef = useRef(null);
    const animationRef = useRef(null);
    const currentValuesRef = useRef(data.map(() => 0));
    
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
        
        const textColor = theme === 'dark' ? '#888' : '#666';
        const axisColor = theme === 'dark' ? '#333' : '#ccc';
        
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
                
                ctx.fillStyle = textColor;
                ctx.font = '10px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(item.label, x + barWidth / 2, height - 5);
            });
            
            ctx.strokeStyle = axisColor;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(padding, padding);
            ctx.lineTo(padding, height - padding);
            ctx.lineTo(width - padding, height - padding);
            ctx.stroke();
            
            for (let i = 0; i <= 4; i++) {
                const y = padding + (chartHeight / 4) * i;
                ctx.strokeStyle = axisColor;
                ctx.beginPath();
                ctx.moveTo(padding - 5, y);
                ctx.lineTo(width - padding, y);
                ctx.stroke();
                
                ctx.fillStyle = textColor;
                ctx.font = '10px sans-serif';
                ctx.textAlign = 'right';
                ctx.fillText((100 - i * 25) + '%', padding - 8, y + 3);
            }
            
            animationRef.current = requestAnimationFrame(animate);
        };
        
        animate();
        
        return () => {
            if (animationRef.current) {
                cancelAnimationFrame(animationRef.current);
            }
        };
    }, [data, width, height, color, theme]);
    
    return <canvas ref={canvasRef} />;
};

// 圆形进度组件
const CircularProgress = ({ value, size, strokeWidth, color, theme = 'dark' }) => {
    const canvasRef = useRef(null);
    const animationRef = useRef(null);
    const currentValueRef = useRef(0);
    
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
        const bgColor = theme === 'dark' ? '#2a2a4a' : '#e0e0e0';
        const textColor = theme === 'dark' ? '#fff' : '#333';
        
        const animate = () => {
            currentValueRef.current += (value - currentValueRef.current) * 0.08;
            
            ctx.clearRect(0, 0, size, size);
            
            ctx.beginPath();
            ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
            ctx.strokeStyle = bgColor;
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
            
            ctx.fillStyle = textColor;
            ctx.font = 'bold 24px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(Math.round(currentValueRef.current) + '%', centerX, centerY);
            
            animationRef.current = requestAnimationFrame(animate);
        };
        
        animate();
        
        return () => {
            if (animationRef.current) {
                cancelAnimationFrame(animationRef.current);
            }
        };
    }, [value, size, strokeWidth, color, theme]);
    
    return <canvas ref={canvasRef} />;
};

// 历史回放图表组件
const HistoryPlaybackChart = ({ 
    historyData, 
    width, 
    height, 
    colors,
    currentIndex,
    onSeek,
    theme = 'dark'
}) => {
    const canvasRef = useRef(null);
    const isDraggingRef = useRef(false);
    
    const draw = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas || !historyData || historyData.timestamps.length === 0) return;
        
        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        ctx.scale(dpr, dpr);
        
        ctx.clearRect(0, 0, width, height);
        
        const padding = { top: 20, right: 20, bottom: 40, left: 50 };
        const chartWidth = width - padding.left - padding.right;
        const chartHeight = height - padding.top - padding.bottom;
        
        const textColor = theme === 'dark' ? '#888' : '#666';
        const gridColor = theme === 'dark' ? '#2a2a4a' : '#e0e0e0';
        const axisColor = theme === 'dark' ? '#444' : '#ccc';
        
        const dataLength = historyData.timestamps.length;
        
        // 绘制网格
        ctx.strokeStyle = axisColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padding.left, padding.top);
        ctx.lineTo(padding.left, height - padding.bottom);
        ctx.lineTo(width - padding.right, height - padding.bottom);
        ctx.stroke();
        
        for (let i = 0; i <= 4; i++) {
            const y = padding.top + (chartHeight / 4) * i;
            ctx.strokeStyle = gridColor;
            ctx.beginPath();
            ctx.moveTo(padding.left, y);
            ctx.lineTo(width - padding.right, y);
            ctx.stroke();
            
            ctx.fillStyle = textColor;
            ctx.font = '10px sans-serif';
            ctx.textAlign = 'right';
            ctx.fillText((100 - i * 25) + '%', padding.left - 8, y + 3);
        }
        
        // 绘制三条线
        const datasets = [
            { data: historyData.cpu, color: colors.cpuLine, label: 'CPU' },
            { data: historyData.memory, color: colors.memoryLine, label: '内存' },
            { data: historyData.disk, color: colors.diskLine, label: '磁盘' }
        ];
        
        datasets.forEach(({ data, color }) => {
            if (data.length < 2) return;
            
            ctx.beginPath();
            data.forEach((value, index) => {
                const x = padding.left + (index / (dataLength - 1)) * chartWidth;
                const y = padding.top + (1 - value / 100) * chartHeight;
                
                if (index === 0) {
                    ctx.moveTo(x, y);
                } else {
                    const prevX = padding.left + ((index - 1) / (dataLength - 1)) * chartWidth;
                    const prevY = padding.top + (1 - data[index - 1] / 100) * chartHeight;
                    const cpX = (prevX + x) / 2;
                    ctx.bezierCurveTo(cpX, prevY, cpX, y, x, y);
                }
            });
            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            ctx.stroke();
        });
        
        // 绘制当前位置指示线
        if (currentIndex >= 0 && currentIndex < dataLength) {
            const x = padding.left + (currentIndex / (dataLength - 1)) * chartWidth;
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            ctx.moveTo(x, padding.top);
            ctx.lineTo(x, height - padding.bottom);
            ctx.stroke();
            ctx.setLineDash([]);
        }
        
        // 绘制时间轴标签
        ctx.fillStyle = textColor;
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'center';
        
        const timeLabels = 5;
        for (let i = 0; i < timeLabels; i++) {
            const index = Math.floor((i / (timeLabels - 1)) * (dataLength - 1));
            const x = padding.left + (i / (timeLabels - 1)) * chartWidth;
            const time = formatTime(historyData.timestamps[index]);
            ctx.fillText(time, x, height - 15);
        }
        
        // 图例
        const legendY = 10;
        let legendX = padding.left;
        datasets.forEach(({ color, label }) => {
            ctx.fillStyle = color;
            ctx.fillRect(legendX, legendY, 12, 3);
            ctx.fillStyle = textColor;
            ctx.font = '11px sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(label, legendX + 16, legendY + 8);
            legendX += 50;
        });
    }, [historyData, width, height, colors, currentIndex, theme]);
    
    useEffect(() => {
        draw();
    }, [draw]);
    
    // 处理拖动
    const handleMouseDown = (e) => {
        isDraggingRef.current = true;
        handleSeek(e);
    };
    
    const handleMouseMove = (e) => {
        if (isDraggingRef.current) {
            handleSeek(e);
        }
    };
    
    const handleMouseUp = () => {
        isDraggingRef.current = false;
    };
    
    const handleSeek = (e) => {
        if (!historyData || historyData.timestamps.length === 0) return;
        
        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        
        const padding = { left: 50, right: 20 };
        const chartWidth = width - padding.left - padding.right;
        
        let ratio = (x - padding.left) / chartWidth;
        ratio = Math.max(0, Math.min(1, ratio));
        
        const index = Math.floor(ratio * (historyData.timestamps.length - 1));
        onSeek(index);
    };
    
    return (
        <canvas 
            ref={canvasRef} 
            style={{ width: width + 'px', height: height + 'px', cursor: 'pointer' }}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
        />
    );
};

// 卡片组件
const Card = ({ title, value, subtitle, children, gradient, theme = 'dark' }) => {
    const textColor = theme === 'dark' ? '#888' : '#666';
    const valueColor = theme === 'dark' ? '#fff' : '#333';
    
    return (
        <div className="card" style={{ background: gradient }}>
            <div className="card-header">
                <h3 className="card-title" style={{ color: textColor }}>{title}</h3>
                <div className="card-value" style={{ color: valueColor }}>{value}</div>
                {subtitle && <div className="card-subtitle" style={{ color: textColor }}>{subtitle}</div>}
            </div>
            <div className="card-content">
                {children}
            </div>
        </div>
    );
};

// 设置面板组件
const SettingsPanel = ({ 
    isOpen, 
    onClose, 
    config, 
    onSave,
    theme
}) => {
    const [localConfig, setLocalConfig] = useState(config);
    
    useEffect(() => {
        setLocalConfig(config);
    }, [config, isOpen]);
    
    if (!isOpen) return null;
    
    const panelBg = theme === 'dark' ? 'rgba(26, 26, 46, 0.98)' : 'rgba(255, 255, 255, 0.98)';
    const textColor = theme === 'dark' ? '#fff' : '#333';
    const borderColor = theme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)';
    
    const handleSave = () => {
        onSave(localConfig);
        onClose();
    };
    
    return (
        <div className="settings-overlay" onClick={onClose}>
            <div className="settings-panel" 
                style={{ 
                    background: panelBg,
                    color: textColor,
                    border: `1px solid ${borderColor}`
                }}
                onClick={e => e.stopPropagation()}
            >
                <div className="settings-header">
                    <h3>设置</h3>
                    <button className="close-btn" onClick={onClose}>✕</button>
                </div>
                
                <div className="settings-content">
                    <div className="setting-item">
                        <label>主题</label>
                        <select 
                            value={localConfig.theme}
                            onChange={e => setLocalConfig({...localConfig, theme: e.target.value})}
                        >
                            <option value="dark">深色</option>
                            <option value="light">浅色</option>
                        </select>
                    </div>
                    
                    <div className="setting-item">
                        <label>图表类型</label>
                        <select 
                            value={localConfig.chartType}
                            onChange={e => setLocalConfig({...localConfig, chartType: e.target.value})}
                        >
                            <option value="line">折线图</option>
                            <option value="bar">条形图</option>
                        </select>
                    </div>
                    
                    <div className="setting-item">
                        <label>刷新频率</label>
                        <select 
                            value={localConfig.refreshRate}
                            onChange={e => setLocalConfig({...localConfig, refreshRate: parseInt(e.target.value)})}
                        >
                            <option value={1000}>1秒</option>
                            <option value={2000}>2秒</option>
                            <option value={5000}>5秒</option>
                        </select>
                    </div>
                    
                    <div className="setting-section">
                        <h4>自定义颜色</h4>
                        <div className="color-picker-grid">
                            <div className="color-item">
                                <label>CPU线条</label>
                                <input 
                                    type="color" 
                                    value={localConfig.customColors.cpuLine}
                                    onChange={e => setLocalConfig({
                                        ...localConfig, 
                                        customColors: {...localConfig.customColors, cpuLine: e.target.value}
                                    })}
                                />
                            </div>
                            <div className="color-item">
                                <label>内存线条</label>
                                <input 
                                    type="color" 
                                    value={localConfig.customColors.memoryLine}
                                    onChange={e => setLocalConfig({
                                        ...localConfig, 
                                        customColors: {...localConfig.customColors, memoryLine: e.target.value}
                                    })}
                                />
                            </div>
                            <div className="color-item">
                                <label>磁盘线条</label>
                                <input 
                                    type="color" 
                                    value={localConfig.customColors.diskLine}
                                    onChange={e => setLocalConfig({
                                        ...localConfig, 
                                        customColors: {...localConfig.customColors, diskLine: e.target.value}
                                    })}
                                />
                            </div>
                            <div className="color-item">
                                <label>卡片背景</label>
                                <input 
                                    type="color" 
                                    value={localConfig.customColors.cardBg}
                                    onChange={e => setLocalConfig({
                                        ...localConfig, 
                                        customColors: {...localConfig.customColors, cardBg: e.target.value}
                                    })}
                                />
                            </div>
                        </div>
                    </div>
                </div>
                
                <div className="settings-footer">
                    <button className="btn-secondary" onClick={onClose}>取消</button>
                    <button className="btn-primary" onClick={handleSave}>保存</button>
                </div>
            </div>
        </div>
    );
};

// 历史回放面板
const HistoryPlaybackPanel = ({ 
    isOpen, 
    onClose, 
    historyData,
    theme
}) => {
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [playbackSpeed, setPlaybackSpeed] = useState(1);
    const intervalRef = useRef(null);
    
    const colors = {
        cpuLine: '#4fc3f7',
        memoryLine: '#ba68c8',
        diskLine: '#81c784'
    };
    
    useEffect(() => {
        if (historyData && historyData.timestamps.length > 0) {
            setCurrentIndex(historyData.timestamps.length - 1);
        }
    }, [historyData]);
    
    useEffect(() => {
        if (isPlaying) {
            intervalRef.current = setInterval(() => {
                setCurrentIndex(prev => {
                    if (prev >= historyData.timestamps.length - 1) {
                        setIsPlaying(false);
                        return prev;
                    }
                    return prev + 1;
                });
            }, 100 / playbackSpeed);
        } else {
            clearInterval(intervalRef.current);
        }
        
        return () => clearInterval(intervalRef.current);
    }, [isPlaying, playbackSpeed, historyData]);
    
    if (!isOpen || !historyData) return null;
    
    const currentData = {
        cpu: historyData.cpu[currentIndex] || 0,
        memory: historyData.memory[currentIndex] || 0,
        disk: historyData.disk[currentIndex] || 0,
        timestamp: historyData.timestamps[currentIndex] || Date.now()
    };
    
    const panelBg = theme === 'dark' ? 'rgba(26, 26, 46, 0.98)' : 'rgba(255, 255, 255, 0.98)';
    const textColor = theme === 'dark' ? '#fff' : '#333';
    const borderColor = theme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)';
    
    return (
        <div className="settings-overlay" onClick={onClose}>
            <div className="playback-panel" 
                style={{ 
                    background: panelBg,
                    color: textColor,
                    border: `1px solid ${borderColor}`
                }}
                onClick={e => e.stopPropagation()}
            >
                <div className="settings-header">
                    <h3>历史数据回放 (最近1小时)</h3>
                    <button className="close-btn" onClick={onClose}>✕</button>
                </div>
                
                <div className="playback-stats">
                    <div className="playback-stat">
                        <span className="stat-label">时间</span>
                        <span className="stat-value">{formatTime(currentData.timestamp)}</span>
                    </div>
                    <div className="playback-stat">
                        <span className="stat-label">CPU</span>
                        <span className="stat-value" style={{color: colors.cpuLine}}>{currentData.cpu.toFixed(1)}%</span>
                    </div>
                    <div className="playback-stat">
                        <span className="stat-label">内存</span>
                        <span className="stat-value" style={{color: colors.memoryLine}}>{currentData.memory.toFixed(1)}%</span>
                    </div>
                    <div className="playback-stat">
                        <span className="stat-label">磁盘</span>
                        <span className="stat-value" style={{color: colors.diskLine}}>{currentData.disk.toFixed(1)}%</span>
                    </div>
                </div>
                
                <div className="playback-chart-container">
                    <HistoryPlaybackChart 
                        historyData={historyData}
                        width={700}
                        height={250}
                        colors={colors}
                        currentIndex={currentIndex}
                        onSeek={setCurrentIndex}
                        theme={theme}
                    />
                </div>
                
                <div className="playback-controls">
                    <button 
                        className="playback-btn"
                        onClick={() => setIsPlaying(!isPlaying)}
                    >
                        {isPlaying ? '⏸ 暂停' : '▶ 播放'}
                    </button>
                    <button 
                        className="playback-btn"
                        onClick={() => {
                            setIsPlaying(false);
                            setCurrentIndex(0);
                        }}
                    >
                        ⏮ 重置
                    </button>
                    <div className="speed-control">
                        <label>速度:</label>
                        <select value={playbackSpeed} onChange={e => setPlaybackSpeed(parseInt(e.target.value))}>
                            <option value={1}>1x</option>
                            <option value={2}>2x</option>
                            <option value={5}>5x</option>
                            <option value={10}>10x</option>
                        </select>
                    </div>
                    <div className="progress-info">
                        {currentIndex + 1} / {historyData.timestamps.length}
                    </div>
                </div>
            </div>
        </div>
    );
};

// 导出数据面板
const ExportPanel = ({
    isOpen,
    onClose,
    onExport,
    theme
}) => {
    const [startTime, setStartTime] = useState('');
    const [endTime, setEndTime] = useState('');
    const [exporting, setExporting] = useState(false);
    const [result, setResult] = useState(null);
    
    useEffect(() => {
        if (isOpen) {
            const now = new Date();
            const oneHourAgo = new Date(now - 3600000);
            setEndTime(now.toISOString().slice(0, 16));
            setStartTime(oneHourAgo.toISOString().slice(0, 16));
            setResult(null);
        }
    }, [isOpen]);
    
    if (!isOpen) return null;
    
    const panelBg = theme === 'dark' ? 'rgba(26, 26, 46, 0.98)' : 'rgba(255, 255, 255, 0.98)';
    const textColor = theme === 'dark' ? '#fff' : '#333';
    const borderColor = theme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)';
    
    const handleExport = async () => {
        setExporting(true);
        const result = await onExport({
            startTime: new Date(startTime).getTime(),
            endTime: new Date(endTime).getTime()
        });
        setResult(result);
        setExporting(false);
    };
    
    return (
        <div className="settings-overlay" onClick={onClose}>
            <div className="export-panel" 
                style={{ 
                    background: panelBg,
                    color: textColor,
                    border: `1px solid ${borderColor}`
                }}
                onClick={e => e.stopPropagation()}
            >
                <div className="settings-header">
                    <h3>导出监控数据</h3>
                    <button className="close-btn" onClick={onClose}>✕</button>
                </div>
                
                <div className="export-content">
                    <div className="export-item">
                        <label>开始时间</label>
                        <input 
                            type="datetime-local" 
                            value={startTime}
                            onChange={e => setStartTime(e.target.value)}
                        />
                    </div>
                    <div className="export-item">
                        <label>结束时间</label>
                        <input 
                            type="datetime-local" 
                            value={endTime}
                            onChange={e => setEndTime(e.target.value)}
                        />
                    </div>
                    
                    {result && (
                        <div className={`export-result ${result.success ? 'success' : 'error'}`}>
                            {result.success 
                                ? `导出成功! 共 ${result.count} 条数据\n保存至: ${result.filePath}`
                                : `导出失败: ${result.message}`
                            }
                        </div>
                    )}
                </div>
                
                <div className="settings-footer">
                    <button className="btn-secondary" onClick={onClose}>取消</button>
                    <button 
                        className="btn-primary" 
                        onClick={handleExport}
                        disabled={exporting}
                    >
                        {exporting ? '导出中...' : '导出CSV'}
                    </button>
                </div>
            </div>
        </div>
    );
};

// 安全的 Electron API 调用
const safeElectronAPI = {
    getSystemStats: async () => {
        if (window.electronAPI?.getSystemStats) {
            try {
                return await window.electronAPI.getSystemStats();
            } catch (e) {
                console.warn('Using fallback data for stats');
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
        if (window.electronAPI?.getCpuInfo) {
            try {
                return await window.electronAPI.getCpuInfo();
            } catch (e) {
                console.warn('Using fallback data for CPU info');
            }
        }
        return { model: 'System Processor', cores: 8, speed: 3000 };
    },
    getConfig: async () => {
        if (window.electronAPI?.getConfig) {
            try {
                return await window.electronAPI.getConfig();
            } catch (e) {}
        }
        return null;
    },
    saveConfig: async (config) => {
        if (window.electronAPI?.saveConfig) {
            try {
                return await window.electronAPI.saveConfig(config);
            } catch (e) {}
        }
        return config;
    },
    getFullHistory: async () => {
        if (window.electronAPI?.getFullHistory) {
            try {
                return await window.electronAPI.getFullHistory();
            } catch (e) {}
        }
        return { cpu: [], memory: [], disk: [], timestamps: [] };
    },
    toggleMiniMode: async () => {
        if (window.electronAPI?.toggleMiniMode) {
            try {
                return await window.electronAPI.toggleMiniMode();
            } catch (e) {}
        }
        return false;
    },
    exportData: async (params) => {
        if (window.electronAPI?.exportData) {
            try {
                return await window.electronAPI.exportData(params);
            } catch (e) {
                return { success: false, message: e.message };
            }
        }
        return { success: false, message: '不支持导出功能' };
    }
};

// 主应用组件
const App = () => {
    const [stats, setStats] = useState({
        cpu: 0,
        memory: { usage: 0, total: 0, used: 0, free: 0 },
        disk: { usage: 0, total: 0, used: 0, free: 0 }
    });
    const [cpuHistory, setCpuHistory] = useState([]);
    const [memoryHistory, setMemoryHistory] = useState([]);
    const [diskHistory, setDiskHistory] = useState([]);
    const [cpuInfo, setCpuInfo] = useState({ model: '加载中...', cores: 0 });
    const [isLoading, setIsLoading] = useState(true);
    const [config, setConfig] = useState({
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
    });
    const [showSettings, setShowSettings] = useState(false);
    const [showHistory, setShowHistory] = useState(false);
    const [showExport, setShowExport] = useState(false);
    const [historyData, setHistoryData] = useState(null);
    
    // 加载配置
    useEffect(() => {
        const loadConfig = async () => {
            const savedConfig = await safeElectronAPI.getConfig();
            if (savedConfig) {
                setConfig(savedConfig);
            }
        };
        loadConfig();
    }, []);
    
    // 获取系统数据
    useEffect(() => {
        const fetchStats = async () => {
            try {
                const data = await safeElectronAPI.getSystemStats();
                setStats(data);
                
                setCpuHistory(prev => [...prev, { value: data.cpu, timestamp: data.timestamp }]);
                setMemoryHistory(prev => [...prev, { value: data.memory.usage, timestamp: data.timestamp }]);
                setDiskHistory(prev => [...prev, { value: data.disk.usage, timestamp: data.timestamp }]);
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
        
        const interval = setInterval(fetchStats, config.refreshRate);
        
        return () => clearInterval(interval);
    }, [config.refreshRate]);
    
    // 打开历史回放
    const openHistoryPlayback = async () => {
        const data = await safeElectronAPI.getFullHistory();
        setHistoryData(data);
        setShowHistory(true);
    };
    
    // 保存配置
    const handleSaveConfig = async (newConfig) => {
        const saved = await safeElectronAPI.saveConfig(newConfig);
        setConfig(saved);
    };
    
    // 导出数据
    const handleExport = async (params) => {
        return await safeElectronAPI.exportData(params);
    };
    
    // 切换迷你窗口
    const handleToggleMini = async () => {
        await safeElectronAPI.toggleMiniMode();
    };
    
    // 获取主题样式
    const getThemeStyles = () => {
        if (config.theme === 'light') {
            return {
                appBg: 'linear-gradient(135deg, #f5f5f5 0%, #e8e8e8 50%, #f0f0f0 100%)',
                headerBg: 'rgba(255, 255, 255, 0.8)',
                cardBg1: `linear-gradient(135deg, ${config.customColors.cardBg} 0%, #e8e8e8 100%)`,
                cardBg2: `linear-gradient(135deg, ${config.customColors.cardBg} 0%, #e8e8e8 100%)`,
                cardBg3: `linear-gradient(135deg, ${config.customColors.cardBg} 0%, #e8e8e8 100%)`,
                footerBg: 'rgba(255, 255, 255, 0.8)',
                textColor: '#333',
                borderColor: 'rgba(0,0,0,0.1)'
            };
        }
        return {
            appBg: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f0f23 100%)',
            headerBg: 'rgba(0, 0, 0, 0.3)',
            cardBg1: 'linear-gradient(135deg, #1e3a5f 0%, #1a1a2e 100%)',
            cardBg2: 'linear-gradient(135deg, #2d1f3d 0%, #1a1a2e 100%)',
            cardBg3: 'linear-gradient(135deg, #1f3d2d 0%, #1a1a2e 100%)',
            footerBg: 'rgba(0, 0, 0, 0.3)',
            textColor: '#fff',
            borderColor: 'rgba(255,255,255,0.1)'
        };
    };
    
    const themeStyles = getThemeStyles();
    
    const cpuBarData = [
        { label: 'CPU', value: typeof stats.cpu === 'number' ? stats.cpu : stats.cpu.usage || 0 }
    ];
    
    const memoryBarData = [
        { label: 'RAM', value: stats.memory.usage }
    ];
    
    const diskBarData = [
        { label: 'Disk', value: stats.disk.usage }
    ];
    
    if (isLoading) {
        return (
            <div className="app" style={{ 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center', 
                flexDirection: 'column', 
                gap: '20px',
                background: themeStyles.appBg
            }}>
                <div style={{ fontSize: '24px', fontWeight: 'bold', color: config.customColors.cpuLine }}>系统监控面板</div>
                <div style={{ fontSize: '16px', color: '#888' }}>正在加载中...</div>
                <div style={{ width: '40px', height: '40px', border: '3px solid #333', borderTop: `3px solid ${config.customColors.cpuLine}`, borderRadius: '50%', animation: 'spin 1s linear infinite' }}></div>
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
        <div className="app" style={{ background: themeStyles.appBg }}>
            <header className="header" style={{ background: themeStyles.headerBg, borderColor: themeStyles.borderColor }}>
                <h1 className="header-title">系统监控面板</h1>
                <div className="header-info" style={{ color: config.theme === 'dark' ? '#888' : '#666' }}>
                    <span>{cpuInfo.model}</span>
                    <span className="divider">|</span>
                    <span>{cpuInfo.cores} 核心</span>
                    <span className="divider">|</span>
                    <button className="header-btn" onClick={openHistoryPlayback}>📊 历史回放</button>
                    <button className="header-btn" onClick={() => setShowExport(true)}>📥 导出</button>
                    <button className="header-btn" onClick={() => setShowSettings(true)}>⚙️ 设置</button>
                    <button className="header-btn" onClick={handleToggleMini}>🔽 迷你窗口</button>
                </div>
            </header>
            
            <main className="main">
                <div className="grid">
                    <Card 
                        title="CPU 使用率" 
                        value={typeof stats.cpu === 'number' ? stats.cpu.toFixed(1) + '%' : (stats.cpu.usage || 0).toFixed(1) + '%'}
                        gradient={themeStyles.cardBg1}
                        theme={config.theme}
                    >
                        <div className="card-body">
                            <div className="chart-row">
                                <CircularProgress 
                                    value={typeof stats.cpu === 'number' ? stats.cpu : stats.cpu.usage || 0} 
                                    size={120} 
                                    strokeWidth={10} 
                                    color={config.customColors.cpuLine}
                                    theme={config.theme}
                                />
                                <div className="bar-chart-container">
                                    <BarChart 
                                        data={cpuBarData} 
                                        width={200} 
                                        height={150} 
                                        color={config.customColors.cpuLine}
                                        theme={config.theme}
                                    />
                                </div>
                            </div>
                            <div className="line-chart-container">
                                <CanvasChart 
                                    data={cpuHistory} 
                                    width={380} 
                                    height={120} 
                                    color={config.customColors.cpuLine}
                                    fillColor={config.customColors.cpuFill}
                                    type={config.chartType}
                                    theme={config.theme}
                                />
                            </div>
                        </div>
                    </Card>
                    
                    <Card 
                        title="内存使用率" 
                        value={stats.memory.usage.toFixed(1) + '%'}
                        subtitle={`已用: ${formatBytes(stats.memory.used)} / 总计: ${formatBytes(stats.memory.total)}`}
                        gradient={themeStyles.cardBg2}
                        theme={config.theme}
                    >
                        <div className="card-body">
                            <div className="chart-row">
                                <CircularProgress 
                                    value={stats.memory.usage} 
                                    size={120} 
                                    strokeWidth={10} 
                                    color={config.customColors.memoryLine}
                                    theme={config.theme}
                                />
                                <div className="bar-chart-container">
                                    <BarChart 
                                        data={memoryBarData} 
                                        width={200} 
                                        height={150} 
                                        color={config.customColors.memoryLine}
                                        theme={config.theme}
                                    />
                                </div>
                            </div>
                            <div className="line-chart-container">
                                <CanvasChart 
                                    data={memoryHistory} 
                                    width={380} 
                                    height={120} 
                                    color={config.customColors.memoryLine}
                                    fillColor={config.customColors.memoryFill}
                                    type={config.chartType}
                                    theme={config.theme}
                                />
                            </div>
                        </div>
                    </Card>
                    
                    <Card 
                        title="磁盘使用率" 
                        value={stats.disk.usage.toFixed(1) + '%'}
                        subtitle={`已用: ${formatBytes(stats.disk.used)} / 总计: ${formatBytes(stats.disk.total)}`}
                        gradient={themeStyles.cardBg3}
                        theme={config.theme}
                    >
                        <div className="card-body">
                            <div className="chart-row">
                                <CircularProgress 
                                    value={stats.disk.usage} 
                                    size={120} 
                                    strokeWidth={10} 
                                    color={config.customColors.diskLine}
                                    theme={config.theme}
                                />
                                <div className="bar-chart-container">
                                    <BarChart 
                                        data={diskBarData} 
                                        width={200} 
                                        height={150} 
                                        color={config.customColors.diskLine}
                                        theme={config.theme}
                                    />
                                </div>
                            </div>
                            <div className="line-chart-container">
                                <CanvasChart 
                                    data={diskHistory} 
                                    width={380} 
                                    height={120} 
                                    color={config.customColors.diskLine}
                                    fillColor={config.customColors.diskFill}
                                    type={config.chartType}
                                    theme={config.theme}
                                />
                            </div>
                        </div>
                    </Card>
                </div>
            </main>
            
            <footer className="footer" style={{ background: themeStyles.footerBg, borderColor: themeStyles.borderColor, color: config.theme === 'dark' ? '#666' : '#888' }}>
                <span>实时刷新间隔: {config.refreshRate / 1000}秒</span>
                <span className="divider">|</span>
                <span>图表类型: {config.chartType === 'line' ? '折线图' : '条形图'}</span>
                <span className="divider">|</span>
                <span>主题: {config.theme === 'dark' ? '深色' : '浅色'}</span>
                <span className="divider">|</span>
                <span>数据点: {cpuHistory.length}</span>
            </footer>
            
            <SettingsPanel 
                isOpen={showSettings}
                onClose={() => setShowSettings(false)}
                config={config}
                onSave={handleSaveConfig}
                theme={config.theme}
            />
            
            <HistoryPlaybackPanel
                isOpen={showHistory}
                onClose={() => setShowHistory(false)}
                historyData={historyData}
                theme={config.theme}
            />
            
            <ExportPanel
                isOpen={showExport}
                onClose={() => setShowExport(false)}
                onExport={handleExport}
                theme={config.theme}
            />
        </div>
    );
};

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
