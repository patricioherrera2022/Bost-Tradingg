import React, { useEffect, useRef, useState } from 'react';
import { createChart, CrosshairMode, CandlestickSeries, LineSeries } from 'lightweight-charts';
import { subscribeToChart } from '../core/ChartAggregator';

export default function LiveChart({ asset = 'crypto' }) {
    const chartContainerRef = useRef();
    const chartRef = useRef();
    const seriesRef = useRef();
    const emaRef = useRef();
    const [error, setError] = useState(null);

    useEffect(() => {
        if (!chartContainerRef.current) return;

        let chartInstance;
        let markers = [];

        try {
            const container = chartContainerRef.current;
            const width = container.clientWidth || 300;
            const height = container.clientHeight || 250;

            chartInstance = createChart(container, {
                width: width,
                height: height,
                layout: {
                    background: { type: 'solid', color: 'rgba(10, 10, 15, 0.5)' },
                    textColor: '#d1d4dc',
                    fontSize: 10,
                    fontFamily: "'Inter', sans-serif",
                },
                grid: {
                    vertLines: { visible: false }, // Limpieza visual (estilo IQ)
                    horzLines: { color: 'rgba(255, 255, 255, 0.03)' },
                },
                crosshair: {
                    mode: CrosshairMode.Normal,
                    vertLine: { 
                        labelBackgroundColor: '#2962FF',
                        color: 'rgba(41, 98, 255, 0.5)',
                        width: 1,
                        style: 3,
                    },
                    horzLine: { 
                        labelBackgroundColor: '#2962FF',
                        color: 'rgba(41, 98, 255, 0.5)',
                        width: 1,
                        style: 3,
                    },
                },
                rightPriceScale: {
                    borderColor: 'rgba(255, 255, 255, 0.05)',
                    autoScale: true,
                    scaleMargins: {
                        top: 0.2, // Más espacio arriba
                        bottom: 0.2,
                    },
                },
                timeScale: {
                    borderColor: 'rgba(197, 203, 206, 0.1)',
                    timeVisible: true,
                    secondsVisible: false,
                    barSpacing: 8,
                },
                handleScroll: {
                    mouseWheel: true,
                    pressedMouseMove: true,
                },
                handleScale: {
                    axisPressedMouseMove: true,
                    mouseWheel: true,
                    pinch: true,
                },
            });

            // Serie de Velas (Principal) - COLORES PREMIUM
            const series = chartInstance.addSeries(CandlestickSeries, {
                upColor: '#00ff7f',
                downColor: '#ff3e3e',
                borderVisible: false,
                wickUpColor: '#00ff7f',
                wickDownColor: '#ff3e3e',
            });

            // Serie de EMA 200 (Indicador Pro)
            const emaSeries = chartInstance.addSeries(LineSeries, {
                color: '#2962FF',
                lineWidth: 2,
                priceLineVisible: false,
                lastValueVisible: false,
                crosshairMarkerVisible: false,
            });
            
            chartRef.current = chartInstance;
            seriesRef.current = series;
            emaRef.current = emaSeries;

            // Función para calcular EMA simple sobre los datos recibidos
            const updateEMA = (data) => {
                if (data.length < 200) return;
                const period = 200;
                const k = 2 / (period + 1);
                let emaData = [];
                let prevEma = data.slice(0, period).reduce((acc, val) => acc + val.close, 0) / period;
                
                for (let i = period; i < data.length; i++) {
                    const currentEma = (data[i].close - prevEma) * k + prevEma;
                    emaData.push({ time: data[i].time, value: currentEma });
                    prevEma = currentEma;
                }
                emaRef.current.setData(emaData);
            };

            const unsubscribe = subscribeToChart((type, eventAsset, payload) => {
                try {
                    if (!seriesRef.current || eventAsset !== asset) return;
                    
                    if (type === 'INITIAL_DATA') {
                        seriesRef.current.setData(payload);
                        updateEMA(payload);
                    }
                    if (type === 'CANDLE_UPDATE' || type === 'CANDLE_CLOSED') {
                        if (payload && typeof payload.time === 'number') {
                            seriesRef.current.update(payload);
                            // Actualización simplificada de EMA para el tick actual
                            // Nota: En un entorno pro, esto se calcularía de forma incremental
                        }
                    }
                    if (type === 'MARKER_ADD') {
                        markers = [...markers, payload].slice(-100);
                        if (seriesRef.current && typeof seriesRef.current.setMarkers === 'function') {
                            seriesRef.current.setMarkers(markers);
                        }
                    }
                } catch (err) {
                    console.warn("Chart update error:", err);
                }
            });

            const handleResize = () => {
                if (chartInstance && container) {
                    chartInstance.applyOptions({
                        width: container.clientWidth,
                        height: container.clientHeight,
                    });
                }
            };

            const resizeObserver = new ResizeObserver(handleResize);
            resizeObserver.observe(container);

            return () => {
                resizeObserver.disconnect();
                unsubscribe();
                chartInstance.remove();
                chartRef.current = null;
                seriesRef.current = null;
                emaRef.current = null;
            };
        } catch (err) {
            console.error("Critical LiveChart Init Error:", err);
            setError(err.message);
        }
    }, [asset]);

    if (error) {
        return (
            <div className="flex-center text-danger" style={{ height: '100%', background: 'rgba(255,0,0,0.05)', padding: '10px', textAlign: 'center' }}>
                <div style={{ maxWidth: '100%', overflow: 'hidden' }}>
                    <p style={{ fontWeight: 800, fontSize: '0.7rem' }}>ERROR {asset.toUpperCase()}</p>
                    <button className="btn" onClick={() => window.location.reload()} style={{ marginTop: '5px', fontSize: '0.5rem' }}>RELOAD</button>
                </div>
            </div>
        );
    }

    return (
        <div style={{ width: '100%', height: '100%', position: 'relative' }}>
            <div 
                ref={chartContainerRef} 
                className="tv-chart-frame"
                style={{ width: '100%', height: '100%', minHeight: '200px' }} 
            />
            {/* Overlay de información Pro */}
            <div style={{ position: 'absolute', top: '10px', left: '10px', zIndex: 10, pointerEvents: 'none', background: 'rgba(0,0,0,0.3)', padding: '4px 8px', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.05)' }}>
                <div style={{ fontSize: '0.65rem', fontWeight: 800, color: '#d1d4dc', display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <span>{asset === 'crypto' ? 'SOL/USDT' : (asset === 'forex' ? 'EUR/USD' : 'AAPL/USD')}</span>
                    <span style={{ color: '#2962FF' }}>EMA 200</span>
                    <span style={{ color: 'var(--success)' }}>LIVE</span>
                </div>
            </div>
        </div>
    );
}

