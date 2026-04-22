import { useTradingStore } from '../store';
import { pushTickToChart } from './ChartAggregator';

let binanceWs = null;
let finnhubWs = null;

let isInitialized = false;

export const initMarketFeeds = () => {
  if (isInitialized) return;
  isInitialized = true;
  
  // --- 1. Binance WebSocket (Crypto - Default / No Key Needed) ---
  const connectBinance = () => {
    if (binanceWs) {
      binanceWs.onclose = null; // Evitar trigger de retry
      binanceWs.close();
    }
    
    // Conectando al stream de trade de SOL (Solana)
    binanceWs = new WebSocket('wss://stream.binance.com:9443/ws/solusdt@trade');
    
    binanceWs.onopen = () => {
      console.log('🔗 Binance WS Connected (SOL/USDT)');
      useTradingStore.getState().setWsStatus('crypto', true);
    };

    binanceWs.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.p) {
        const price = parseFloat(message.p);
        useTradingStore.getState().updatePrices({ crypto: price });
        pushTickToChart(price, 'crypto');
      }
    };

    binanceWs.onerror = (err) => {
      console.error('Binance WS Error:', err);
    };

    binanceWs.onclose = () => {
      console.log('Binance WS Closed, retrying in 5s...');
      useTradingStore.getState().setWsStatus('crypto', false);
      setTimeout(connectBinance, 5000);
    };
  };

  connectBinance();

  // Inicializar Finnhub si hay key
  const currentKey = useTradingStore.getState().apiKeys.finnhub;
  if(currentKey) {
    connectFinnhub(currentKey);
  }
};

// --- 2. Finnhub WebSocket (Forex & Stocks - Needs API Key) ---
export const connectFinnhub = (token) => {
  if (finnhubWs) {
    finnhubWs.onclose = null;
    finnhubWs.close();
  }
  
  if (!token) {
    console.log('No Finnhub token provided. Falling back to simulator for Forex & Stocks.');
    useTradingStore.getState().setWsStatus('forex', false);
    useTradingStore.getState().setWsStatus('stocks', false);
    return;
  }

    try {
      finnhubWs = new WebSocket(`wss://ws.finnhub.io?token=${token}`);
      
      finnhubWs.onopen = () => {
        console.log('🔗 Finnhub WS Connected');
        useTradingStore.getState().setWsStatus('forex', true);
        useTradingStore.getState().setWsStatus('stocks', true);
        
        // Suscribirse a AAPL (Acciones) y EUR/USD (OANDA:EUR_USD o binance, pero usaremos OANDA)
        finnhubWs.send(JSON.stringify({ 'type': 'subscribe', 'symbol': 'AAPL' }));
        finnhubWs.send(JSON.stringify({ 'type': 'subscribe', 'symbol': 'OANDA:EUR_USD' }));
        // Alternativa forex: BINANCE:EURUSDT si finnhub no tiene OANDA habilitado en free tier
      };

      finnhubWs.onmessage = (event) => {
        const message = JSON.parse(event.data);
        if (message.type === 'trade' && message.data && message.data.length > 0) {
          const updates = {};
          message.data.forEach(trade => {
            if (trade.s === 'AAPL') updates.stocks = parseFloat(trade.p);
            if (trade.s === 'OANDA:EUR_USD' || trade.s.includes('EUR_USD')) updates.forex = parseFloat(trade.p);
          });
          if (Object.keys(updates).length > 0) {
            useTradingStore.getState().updatePrices(updates);
          }
        }
      };

      finnhubWs.onerror = (err) => {
        console.error('Finnhub WS Error:', err);
      };

      finnhubWs.onclose = () => {
      console.log('Finnhub WS Closed');
      useTradingStore.getState().setWsStatus('forex', false);
      useTradingStore.getState().setWsStatus('stocks', false);
    };
  } catch(e) {
    console.error("Finnhub integration failed", e);
  }
};
