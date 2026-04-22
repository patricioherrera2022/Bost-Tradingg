import { useTradingStore } from '../store';

let candleStates = {
    crypto: { currentCandle: null, currentCandleStart: 0 },
    forex: { currentCandle: null, currentCandleStart: 0 },
    stocks: { currentCandle: null, currentCandleStart: 0 }
};

const CANDLE_INTERVAL_MS = 2000; 

// Callbacks para UI
const listeners = [];

export const subscribeToChart = (callback) => {
  listeners.push(callback);
  return () => {
    const idx = listeners.indexOf(callback);
    if(idx > -1) listeners.splice(idx, 1);
  };
};

const emit = (type, asset, payload) => {
  listeners.forEach(cb => cb(type, asset, payload));
};

export const pushTickToChart = (price, asset = 'crypto') => {
  const now = Date.now();
  const state = candleStates[asset] || candleStates.crypto;
  
  if (!state.currentCandle || now - state.currentCandleStart > CANDLE_INTERVAL_MS) {
    if (state.currentCandle) {
        emit('CANDLE_CLOSED', asset, { ...state.currentCandle });
    }
    
    state.currentCandleStart = now;
    const timeInSeconds = Math.floor(now / 1000); 
    
    state.currentCandle = {
      time: timeInSeconds,
      open: price,
      high: price,
      low: price,
      close: price
    };
  } else {
    state.currentCandle.high = Math.max(state.currentCandle.high, price);
    state.currentCandle.low = Math.min(state.currentCandle.low, price);
    state.currentCandle.close = price;
  }
  
  emit('CANDLE_UPDATE', asset, { ...state.currentCandle });
};

// Nueva función para inyectar historial de golpe (Pre-warm)
export const pushHistoryToChart = (asset, history) => {
    emit('INITIAL_DATA', asset, history);
};

export const dispatchMarker = (asset, botId, botColor, type, price) => {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const isLong = type === 'LONG' || type === 'COMPRA';
  
  const marker = {
    time: nowSeconds,
    position: isLong ? 'belowBar' : 'aboveBar',
    color: botColor,
    shape: isLong ? 'arrowUp' : 'arrowDown',
    text: `${type} @ ${price}`
  };
  
  emit('MARKER_ADD', asset, marker);
};
