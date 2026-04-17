import React, { useEffect, useRef } from 'react';
import { createChart, CandlestickSeries } from 'lightweight-charts';
import { subscribeToChart } from '../core/ChartAggregator';

export default function LiveChart() {
  const chartContainerRef = useRef();
  const chartRef = useRef(null);
  const candlestickSeriesRef = useRef(null);
  const markersRef = useRef([]);

  useEffect(() => {
    // Inicializar el gráfico
    const chartOptions = { 
      layout: { 
        textColor: '#94a3b8', 
        background: { type: 'solid', color: 'transparent' } // Encaja con el glassmorphism
      },
      grid: {
        vertLines: { color: 'rgba(255,255,255,0.05)' },
        horzLines: { color: 'rgba(255,255,255,0.05)' }
      },
      timeScale: {
        timeVisible: true,
        secondsVisible: true,
      },
      crosshair: {
        mode: 1 // Magnet
      }
    };
    
    // Auto Resize logic
    const handleResize = () => {
        if(chartContainerRef.current && chartRef.current) {
            chartRef.current.applyOptions({ width: chartContainerRef.current.clientWidth });
        }
    };

    if (chartContainerRef.current) {
      try {
        chartRef.current = createChart(chartContainerRef.current, chartOptions);
        handleResize();

        candlestickSeriesRef.current = chartRef.current.addSeries(CandlestickSeries, {
          upColor: '#10b981', 
          downColor: '#f43f5e', 
          borderDownColor: '#f43f5e', 
          borderUpColor: '#10b981', 
          wickDownColor: '#f43f5e', 
          wickUpColor: '#10b981',
        });
      } catch (err) {
        console.error("Error al inicializar el gráfico:", err);
      }
    }

    window.addEventListener('resize', handleResize);

    // Escuchar data de ChartAggregator
    const unsubscribe = subscribeToChart((type, payload) => {
      if (!candlestickSeriesRef.current) return;
      
      if (type === 'CANDLE_UPDATE' || type === 'CANDLE_CLOSED') {
        candlestickSeriesRef.current.update(payload);
      }
      else if (type === 'MARKER_ADD') {
        const sortedMarkers = [...markersRef.current, payload].sort((a,b) => a.time - b.time);
        markersRef.current = sortedMarkers;
        candlestickSeriesRef.current.setMarkers(sortedMarkers);
      }
    });

    return () => {
      window.removeEventListener('resize', handleResize);
      unsubscribe();
      if(chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null;
      }
    };
  }, []);

  return (
    <div 
      ref={chartContainerRef} 
      style={{ width: '100%', height: '100%', position: 'relative' }}
    />
  );
}
