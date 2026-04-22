import { useTradingStore } from '../store';
import { subscribeToChart, pushTickToChart, dispatchMarker, pushHistoryToChart } from './ChartAggregator';
import { calculateEMA, calculateRSI, calculateVWAP, detectConsolidation, detectMicroTrend, calculateVolatilityZScore, confirmVolumeStrength, detectFVG, detectOrderBlocks, calculateAdaptiveRSI, calculateATR, detectCrossover } from './IndicatorUtils';
import { runDecisionEngine } from './DecisionEngine';

let buffers = {
    crypto: [],  // SOL
    btc: [],
    eth: [],
    forex: [],
    stocks: []
};

let isOrchestratorStarted = false;

const seedInitialData = () => {
  const markets = ['crypto', 'btc', 'eth', 'forex', 'stocks'];
  const now = Math.floor(Date.now() / 1000);
  
  markets.forEach(market => {
      const state = useTradingStore.getState();
      let basePrice = state.prices[market] || (market === 'crypto' ? 145 : (market === 'forex' ? 1.08 : 175));
      
  // Retroceder 300 velas para que EMA 200 y otros indicadores operen de inmediato
  for(let i = 300; i >= 0; i--) {
          const time = now - (i * 60); // 60s para que las velas se vean profesionales
          const drift = (Math.random() - 0.5) * (basePrice * 0.005);
          const high = basePrice + Math.abs(drift) * 1.1;
          const low = basePrice - Math.abs(drift) * 1.1;
          const close = basePrice + drift;
          
          // Simular velas cerradas directamente en el buffer
          const candle = { time, open: basePrice, high, low, close };
          buffers[market].push(candle);
          
          // Actualizar precio base para la siguiente vela
          basePrice = close;
      }
      
      // Enviar historial completo al ChartAggregator
      pushHistoryToChart(market, buffers[market]);
  });
};

export const startOrchestrator = () => {
    if (isOrchestratorStarted) return;
    if (!isOrchestratorStarted) {
    seedInitialData();
    isOrchestratorStarted = true;
  }

    console.log("🚀 Orquestador Q-ELITE Iniciado (Solana Bridge Active)");
    
    // Sincronizar balance real cada 30 segundos si está en modo REAL
    setInterval(() => {
        const { currentMode, syncRealSolana } = useTradingStore.getState();
        if (currentMode === 'REAL') syncRealSolana();
    }, 30000);
    
    subscribeToChart((type, asset, payload) => {
    if (type === 'CANDLE_CLOSED') {
      const candle = { ...payload, volume: Math.random() * 50 + 20 };
      const targetBuffer = buffers[asset];
      if (targetBuffer) {
          targetBuffer.push(candle);
          if (targetBuffer.length > 500) targetBuffer.shift();
      }
      
      if (asset === 'crypto' && buffers.crypto.length % 100 === 0) { 
        useTradingStore.getState().addIAReport({
            time: new Date().toISOString(),
            msg: `IA Q-ELITE: Procesando bloque de ${buffers.crypto.length} velas en SOLANA. Salud estable.`
        });
      }
    }
  });

  // Ticker de Alta Frecuencia (1.5s)
  setInterval(() => {
    const state = useTradingStore.getState();
    if (state.failsafeTriggered) return;

    const tick = state.marketTick + 1;
    const wsStatus = state.wsStatus;
    const currentMode = state.currentMode;
    const account = state.accounts[currentMode];

    // --- 1. ACTUALIZACIÓN DE PRECIOS (Multi-Asset Hub) ---
    // Reducido a 0.5% por segundo para velas realistas con cuerpo sólido
    const randomDriftSim = (current) => {
        const driftFactor = currentMode === 'DEMO' ? 0.005 : 0.002; 
        return current + (current * (Math.random() * driftFactor - (driftFactor/2)));
    };
    const simUpdates = {};
    
    // Crypto Hub (Tracking SOL, BTC, ETH)
    ['crypto', 'btc', 'eth'].forEach(key => {
        const basePrice = key === 'crypto' ? (state.prices.crypto || 140) : (key === 'btc' ? (state.prices.btc || 65000) : (state.prices.eth || 3500));
        simUpdates[key] = randomDriftSim(basePrice);
    });
    
    // Emitir ticks para los gráficos
    pushTickToChart(simUpdates.crypto, 'crypto'); // Chart 1 (SOL)
    pushTickToChart(simUpdates.btc, 'btc');       // No chart but scanner buffer
    pushTickToChart(simUpdates.eth, 'eth');       // No chart but scanner buffer
    
    // Forex & Stocks
    simUpdates.forex = randomDriftSim(state.prices.forex || 1.0850);
    pushTickToChart(simUpdates.forex, 'forex');
    
    simUpdates.stocks = randomDriftSim(state.prices.stocks || 175.00);
    pushTickToChart(simUpdates.stocks, 'stocks');
    
    state.updatePrices(simUpdates);

    // --- 2. LÓGICA MACRO SENIOR (Cada 3 ticks) ---
    if (tick % 3 === 0) {
      const solBuffer = buffers.crypto;
      const pricesArr = solBuffer.map(c => c.close);
      const ema50 = calculateEMA(pricesArr, 50);
      const ema200 = calculateEMA(pricesArr, 200);
      
      let macroState = state.macroState;
      if (ema50 && ema200) {
          const trend = ema50 > ema200 ? 'UP' : 'DOWN';
          const dist = Math.abs(ema50 - ema200) / ema200;
          
          // Umbral de protección optimizado para permitir trades de alta calidad
          const newMacroState = dist < 0.001 ? 'PROTECCIÓN' : (trend === 'UP' ? 'RISK ON' : 'RISK OFF');
          
          if (newMacroState !== macroState) {
              state.addIAReport({ 
                  time: new Date().toISOString(), 
                  msg: `SISTEMA: Cambio de Régimen Macro -> ${newMacroState}. Ajustando agresividad.` 
              });
              macroState = newMacroState;
          }
      }
      state.setMarketData({ 
        macroState, 
        marketTick: tick,
        sentimentScore: Math.min(100, Math.max(0, state.sentimentScore + (Math.random() * 4 - 2))),
        btcCorrelation: 0.7 + (Math.random() * 0.2)
      });
    } else {
      state.setMarketData({ marketTick: tick });
    }

    // --- 3. REGLAS DE SEGURIDAD ABSOLUTAS ---
    
    // A. Drawdown Límites
    if (account.drawdownActual > 5) {
        state.triggerFailsafe("STOP TOTAL: Drawdown > 5%. Preservando capital restante.");
        return;
    }
    if (account.drawdownActual > 3) {
        // Modo Defensivo (No alertado aqui, se maneja por UI, pero bloqueamos trades)
        if (tick % 10 === 0) state.addIAReport({ time: new Date().toISOString(), msg: "ALERTA: Modo Defensivo Activo (DD > 3%). Nuevas operaciones pausadas." });
        return; 
    }

    // B. Riesgo Máximo Simultáneo (5%)
    if (account.activeRisk >= 5) return;

    // --- 4. MOTOR DE EJECUCIÓN TÉCNICA (Multi-Agent Grid) ---
    const botsActivos = Object.values(state.bots).filter(b => b.active && b.status === 'activo');

    botsActivos.forEach(bot => {
      const assetClasses = {
          'trend': ['SOL/USDC', 'BTC/USDT', 'ETH/USDT'],
          'scalping': ['SOL/USDC', 'BTC/USDT'],
          'breakout': ['SOL/USDC', 'ETH/USDT'],
          'forex': ['EUR/USD'],
          'stocks': ['AAPL/USD']
      };
      
      const targetAssets = assetClasses[bot.id] || ['SOL/USDC'];
      
      targetAssets.forEach(assetName => {
          const assetKey = assetName.includes('/') ? (assetName.split('/')[0].toLowerCase()) : 'crypto';
          const normalizedKey = assetKey === 'sol' ? 'crypto' : (['btc', 'eth'].includes(assetKey) ? assetKey : (assetKey === 'eur' ? 'forex' : 'stocks'));
          
          const buffer = buffers[normalizedKey === 'btc' || normalizedKey === 'eth' ? 'crypto' : normalizedKey];
          // Nota: Para simplificar, btc/eth comparten el buffer de crypto en este prototipo, 
          // pero en PRO cada uno tendría su buffer. Usaremos buffers[normalizedKey] si existe.
          const activeBuffer = buffers[normalizedKey] || buffers.crypto;
          const closePrices = activeBuffer.map(c => c.close);
          const currentPrice = state.prices[normalizedKey];

          if (!currentPrice || activeBuffer.length < 20) return;

          // 4A. Actualización de Status
          const ema50 = calculateEMA(closePrices, 50);
          const ema200 = calculateEMA(closePrices, 200);
          const rsi = calculateRSI(closePrices, 14);

          // Status dinámico corregido
          if (tick % 5 === 0) {
              state.setBotStatus(bot.id, `Analizando ${assetName}... (RSI: ${rsi ? rsi.toFixed(0) : '?'})`);
          }

          // 4B. Ejecución Táctica (SENTINEL SMC)
          let signal = null;
          const { aiParams } = bot;

          // Filtro de Correlación (Sentinel)
          const btcBuffer = buffers.btc;
          const btcPrices = btcBuffer.length > 10 ? btcBuffer.map(c => c.close) : null;
          const btcTrend = btcPrices ? detectMicroTrend(btcPrices) : 'NEUTRAL';

          // Detección SMC
          const fvg = detectFVG(activeBuffer);
          const obs = detectOrderBlocks(activeBuffer);
          const adaptRSI = calculateAdaptiveRSI(closePrices, state.volatility === 'HIGH' ? 1.5 : 1);

          if (bot.id === 'aggresive') {
              // --- ESTRATEGIA 1: PULSE SCALPER (Alta Frecuencia) ---
              // Busca anomalías en RSI y dirección rápida
              if (rsi) {
                  const mt = detectMicroTrend(closePrices);
                  if ((rsi < 40 && mt === 'UP') || (rsi < 30)) signal = 'LONG';
                  else if ((rsi > 60 && mt === 'DOWN') || (rsi > 70)) signal = 'SHORT';
                  
                  if (signal && tick % 5 === 0) {
                      state.addIAReport({ time: new Date().toISOString(), msg: `PULSE: Oportunidad de scalping rápido en ${assetName}.` });
                  }
              }
          } else if (bot.id === 'moderate') {
              // --- ESTRATEGIA 2: TREND EXPERT (Seguimiento) ---
              const ema21 = calculateEMA(closePrices, 21);
              const ema55 = calculateEMA(closePrices, 55);
              if (ema21 && ema55) {
                  if (ema21 > ema55 && currentPrice > ema21) signal = 'LONG';
                  else if (ema21 < ema55 && currentPrice < ema21) signal = 'SHORT';
              }
          } else if (bot.id === 'conservative') {
              // --- ESTRATEGIA 3: INSTITUTIONAL (VWAP + FVG) ---
              const vwap = calculateVWAP(activeBuffer);
              const fvg = detectFVG(activeBuffer);
              if (vwap && fvg) {
                  if (currentPrice > vwap && fvg.type === 'BULLISH') signal = 'LONG';
                  else if (currentPrice < vwap && fvg.type === 'BEARISH') signal = 'SHORT';
              }
          }

          if (signal) {
              const execProbability = currentMode === 'DEMO' ? 0.98 : 0.5; // Casi instantáneo en Demo
              if (Math.random() < (execProbability * aiParams.freqMult)) { 
                  const tradeId = Math.random().toString(36).substring(7);
                  const riskFinal = aiParams.riskMult;

                  if (account.activeRisk + riskFinal > 10) return;

                  state.addTrade({
                      id: tradeId, botId: bot.id, botName: bot.name,
                      asset: assetName, type: signal, entryPrice: currentPrice.toFixed(normalizedKey === 'forex' ? 4 : 2),
                      sl: "Dinámico (AI)", tp: "Ajustado",
                      risk: riskFinal, openTime: new Date().toISOString()
                  });

                  // SOLO enviar marcador al gráfico si el asset coincide EXACTAMENTE con el hub visual
                  if (activeAsset === normalizedKey) {
                    dispatchMarker(normalizedKey, bot.id, bot.color, signal, currentPrice.toFixed(2));
                  }
              }
          }
      });
    });

    // --- 5. GESTIÓN DE POSICIONES ACTIVAS ---
    if (account.tradesAbiertos.length > 0) {
        account.tradesAbiertos.forEach(trade => {
            if (Math.random() > 0.92) { // Cierre probabilístico simulado
                const winRateBase = 0.51; 
                const isWin = Math.random() < winRateBase;
                
                // Escalar P&L para que sea visible (basado en el monto del bot)
                const bot = state.bots[trade.botId];
                const baseAmount = bot?.aiParams?.tradeAmount || 10;
                const pnl = isWin ? (baseAmount * 0.15) : (baseAmount * -0.10); // 15% win / 10% loss simulado
                
                state.closeTrade(trade.id, { pnl: parseFloat(pnl.toFixed(2)), resultType: isWin ? 'TP' : 'SL' });
            }
        });
    }

    // --- 6. LOG DE ACTIVIDAD (Heartbeat) ---
    if (tick % 60 === 0 && account.tradesAbiertos.length === 0) {
        state.addIAReport({
            time: new Date().toISOString(),
            msg: `IA ESCANEANDO: Mercado en calma. Buscando puntos de entrada en modo ${state.macroState}.`
        });
    }

  }, 1000); // REESTRUCTURADO A 1 SEGUNDO PARA ACTIVIDAD TOTAL
};

let lastRealTradeTime = 0;
const REAL_TRADE_COOLDOWN = 15000; // 15 segundos entre trades reales
