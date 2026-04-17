import { useTradingStore } from '../store';

let currentCandle = null;
let currentCandleStart = 0;
const CANDLE_INTERVAL_MS = 2000; // 2 segundos por vela para que se vea velocidad en el demo

// Callbacks para UI
const listeners = [];

export const subscribeToChart = (callback) => {
  listeners.push(callback);
  return () => {
    const idx = listeners.indexOf(callback);
    if(idx > -1) listeners.splice(idx, 1);
  };
};

const emit = (type, payload) => {
  listeners.forEach(cb => cb(type, payload));
};

export const pushTickToChart = (price) => {
  const now = Date.now();
  // El tiempo de TradingView lightweight charts por defecto es timestamp en segundos.
  // Utilizaremos un tick base agnóstico
  
  if (!currentCandle || now - currentCandleStart > CANDLE_INTERVAL_MS) {
    // Si la vela se cierra, empaquetar y emitir
    if (currentCandle) {
        emit('CANDLE_CLOSED', { ...currentCandle });
    }
    
    // Nueva vela
    currentCandleStart = now;
    // Lightweight chart uses UTC timestamp in seconds for the x-axis typically
    const timeInSeconds = Math.floor(now / 1000); 
    
    currentCandle = {
      time: timeInSeconds, // TV Time
      open: price,
      high: price,
      low: price,
      close: price
    };
  } else {
    // Actualizar vela en curso
    currentCandle.high = Math.max(currentCandle.high, price);
    currentCandle.low = Math.min(currentCandle.low, price);
    currentCandle.close = price;
  }
  
  // Siempre emitir la vela parcial para que se mueva en el gráfico en tiempo real
  emit('CANDLE_UPDATE', { ...currentCandle });
};

// Hook global para registrar marcadores en el grafico desde el Orquestador
export const dispatchMarker = (botId, botColor, type, price) => {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const isLong = type === 'LONG' || type === 'COMPRA';
  
  const marker = {
    time: nowSeconds,
    position: isLong ? 'belowBar' : 'aboveBar',
    color: botColor,
    shape: isLong ? 'arrowUp' : 'arrowDown',
    text: `${type} @ ${price}`
  };
  
  emit('MARKER_ADD', marker);
};
