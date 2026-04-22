import { useTradingStore } from '../store';
import { subscribeToChart, pushTickToChart, dispatchMarker, pushHistoryToChart } from './ChartAggregator';
import { calculateEMA, calculateRSI, calculateVWAP, detectMicroTrend, detectFVG, calculateVolatilityZScore, confirmVolumeStrength } from './IndicatorUtils';

let buffers = {
    crypto: [],  // SOL
    btc: [],
    eth: [],
    forex: [],
    stocks: []
};

let isOrchestratorStarted = false;
const signalMemory = new Map();
const botModels = new Map();

const BASE_SIGNAL_WEIGHTS = {
  trend: 1,
  momentum: 1,
  vwap: 1,
  fvg: 1,
  volume: 1,
  macro: 1,
  volatility: 1
};

const getSignalMemory = (botId, asset) => {
  const key = `${botId}:${asset}`;
  if (!signalMemory.has(key)) {
    signalMemory.set(key, {
      cooldownUntil: 0,
      confidenceEMA: 0.55,
      lastDirection: null,
      lastTradeTime: 0
    });
  }
  return signalMemory.get(key);
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const getRecentBotTrades = (account, botId, limit = 25) => {
  const history = account?.historialTrades || [];
  return history
    .filter(trade => trade.botId === botId || trade.bot_id === botId)
    .slice(0, limit);
};

const getAdaptiveBotModel = (bot, account, macroState, tick) => {
  const current = botModels.get(bot.id);
  if (current && tick - current.lastTick < 20) return current;

  const recent = getRecentBotTrades(account, bot.id, 30);
  if (recent.length < 6) {
    const coldStartModel = {
      weights: { ...BASE_SIGNAL_WEIGHTS },
      thresholdAdjustment: 0,
      riskAdjustment: 1,
      profile: 'BASE',
      lastTick: tick
    };
    botModels.set(bot.id, coldStartModel);
    return coldStartModel;
  }

  const wins = recent.filter(t => (t.pnl || 0) > 0).length;
  const winRate = wins / recent.length;
  const avgPnl = recent.reduce((sum, t) => sum + (t.pnl || 0), 0) / recent.length;
  const profitFactor = Math.abs(
    recent.filter(t => (t.pnl || 0) > 0).reduce((sum, t) => sum + (t.pnl || 0), 0) /
    (recent.filter(t => (t.pnl || 0) < 0).reduce((sum, t) => sum + Math.abs(t.pnl || 0), 0) || 1)
  );

  const isDefensive = macroState === 'PROTECCIÓN' || winRate < 0.45 || profitFactor < 0.95;
  const isAggressive = macroState === 'RISK ON' && winRate > 0.58 && avgPnl > 0;

  const weights = { ...BASE_SIGNAL_WEIGHTS };
  if (isDefensive) {
    weights.trend = 1.18;
    weights.vwap = 1.1;
    weights.momentum = 0.9;
    weights.volatility = 0.82;
  } else if (isAggressive) {
    weights.trend = 1.02;
    weights.momentum = 1.12;
    weights.fvg = 1.1;
    weights.volatility = 1.12;
  } else {
    weights.trend = 1.06;
    weights.momentum = 1.02;
    weights.vwap = 1.03;
  }

  const thresholdAdjustment = clamp((0.52 - winRate) * 0.22, -0.05, 0.08);
  const riskAdjustment = clamp(0.9 + ((winRate - 0.5) * 0.7) + (avgPnl > 0 ? 0.08 : -0.06), 0.72, 1.22);

  const model = {
    weights,
    thresholdAdjustment,
    riskAdjustment,
    profile: isDefensive ? 'DEFENSIVE' : isAggressive ? 'AGGRESSIVE' : 'BALANCED',
    lastTick: tick
  };

  botModels.set(bot.id, model);
  return model;
};

const computeDynamicThreshold = (botId, macroState, volatilityZ) => {
  const baseByBot = {
    aggresive: 0.58,
    moderate: 0.64,
    conservative: 0.70
  };
  const base = baseByBot[botId] || 0.65;
  const macroPenalty = macroState === 'PROTECCIÓN' ? 0.06 : 0;
  const volatilityPenalty = Math.abs(volatilityZ) > 1.4 ? 0.04 : 0;
  return clamp(base + macroPenalty + volatilityPenalty, 0.55, 0.85);
};

const getDirectionalSignal = ({ bot, closePrices, activeBuffer, currentPrice, macroState, weights = BASE_SIGNAL_WEIGHTS }) => {
  const ema21 = calculateEMA(closePrices, 21);
  const ema55 = calculateEMA(closePrices, 55);
  const ema200 = calculateEMA(closePrices, 200);
  const rsi = calculateRSI(closePrices, 14);
  const vwap = calculateVWAP(activeBuffer);
  const microTrend = detectMicroTrend(closePrices);
  const fvg = detectFVG(activeBuffer);
  const volatilityZ = calculateVolatilityZScore(closePrices, 30);
  const hasVolumeSupport = confirmVolumeStrength(activeBuffer, 10);

  if (!ema21 || !ema55 || !ema200 || !rsi || !vwap) {
    return { signal: null, confidence: 0, volatilityZ, reason: 'Insufficient indicator context', rsi };
  }

  let longScore = 0;
  let shortScore = 0;
  const reasons = [];

  // Tendencia estructural
  if (ema21 > ema55) longScore += (0.14 * weights.trend);
  if (ema21 < ema55) shortScore += (0.14 * weights.trend);
  if (currentPrice > ema200) longScore += (0.14 * weights.trend);
  if (currentPrice < ema200) shortScore += (0.14 * weights.trend);

  // Momentum y oscilador
  if (rsi >= 47 && rsi <= 63) {
    if (microTrend === 'UP') longScore += (0.12 * weights.momentum);
    if (microTrend === 'DOWN') shortScore += (0.12 * weights.momentum);
  }
  if (rsi < 35) longScore += (0.09 * weights.momentum);
  if (rsi > 65) shortScore += (0.09 * weights.momentum);

  // Relación con VWAP
  if (currentPrice > vwap) longScore += (0.11 * weights.vwap);
  if (currentPrice < vwap) shortScore += (0.11 * weights.vwap);

  // Smart money filter
  if (fvg?.type === 'BULLISH') {
    longScore += (0.08 * weights.fvg);
    reasons.push('FVG bullish detectado');
  }
  if (fvg?.type === 'BEARISH') {
    shortScore += (0.08 * weights.fvg);
    reasons.push('FVG bearish detectado');
  }

  // Volumen para reducir falsos positivos
  if (hasVolumeSupport) {
    longScore += (0.06 * weights.volume);
    shortScore += (0.06 * weights.volume);
  }

  // Sesgo macro
  if (macroState === 'RISK ON') {
    longScore += (0.05 * weights.macro);
    shortScore -= (0.03 * weights.macro);
  } else if (macroState === 'RISK OFF') {
    shortScore += (0.05 * weights.macro);
    longScore -= (0.03 * weights.macro);
  }

  // Personalidad por bot
  if (bot.id === 'aggresive') {
    if (Math.abs(volatilityZ) > 1) {
      longScore += (0.05 * weights.volatility);
      shortScore += (0.05 * weights.volatility);
      reasons.push('Modo agresivo favorece volatilidad');
    }
  } else if (bot.id === 'moderate') {
    if (Math.abs(ema21 - ema55) / ema55 > 0.0015) {
      longScore += ema21 > ema55 ? 0.05 : 0;
      shortScore += ema21 < ema55 ? 0.05 : 0;
    }
  } else if (bot.id === 'conservative') {
    longScore *= 0.9;
    shortScore *= 0.9;
    if (Math.abs(volatilityZ) > 1.3) {
      longScore -= 0.08;
      shortScore -= 0.08;
      reasons.push('Conservador evita volatilidad extrema');
    }
  }

  longScore = clamp(longScore, 0, 1);
  shortScore = clamp(shortScore, 0, 1);

  const signal = longScore >= shortScore ? 'LONG' : 'SHORT';
  const confidence = Math.max(longScore, shortScore);

  if (reasons.length === 0) {
    reasons.push(`EMA21/55=${ema21 > ema55 ? 'ALCISTA' : 'BAJISTA'}`);
  }

  return {
    signal,
    confidence,
    volatilityZ,
    rsi,
    reason: reasons.join(' | ')
  };
};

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
    const currentMode = state.currentMode;
    const account = state.accounts[currentMode];
    const activeAsset = state.activeAsset;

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
      const botModel = getAdaptiveBotModel(bot, account, state.macroState, tick);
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
          
          const activeBuffer = buffers[normalizedKey] || buffers.crypto;
          const closePrices = activeBuffer.map(c => c.close);
          const currentPrice = state.prices[normalizedKey];

          if (!currentPrice || activeBuffer.length < 20) return;

          // 4A. Evaluación Inteligente de Señal
          const { signal, confidence, volatilityZ, reason, rsi } = getDirectionalSignal({
            bot,
            closePrices,
            activeBuffer,
            currentPrice,
            macroState: state.macroState,
            weights: botModel.weights
          });
          const { aiParams } = bot;
          const memory = getSignalMemory(bot.id, normalizedKey);
          const dynamicThreshold = clamp(
            computeDynamicThreshold(bot.id, state.macroState, volatilityZ) + botModel.thresholdAdjustment,
            0.52,
            0.9
          );
          const now = Date.now();

          // Status dinámico
          if (tick % 5 === 0) {
              state.setBotStatus(
                bot.id,
                `${assetName}: RSI ${rsi ? rsi.toFixed(0) : '?'} | Conf ${(confidence * 100).toFixed(0)}% | Th ${(dynamicThreshold * 100).toFixed(0)}% | ${botModel.profile}`
              );
          }

          if (!signal || now < memory.cooldownUntil) return;
          if (confidence < dynamicThreshold) return;

          const antiFlipPenalty = memory.lastDirection && memory.lastDirection !== signal ? 0.04 : 0;
          const finalConfidence = clamp(confidence - antiFlipPenalty, 0, 1);
          if (finalConfidence < dynamicThreshold) return;

          const executionWeight = clamp((finalConfidence - dynamicThreshold) * 2 + 0.45, 0.2, 0.98);
          const executionRoll = Math.random();
          if (executionRoll > executionWeight * aiParams.freqMult) return;

          // Gestión avanzada de riesgo por confianza + performance bot
          const totalTrades = bot.wins + bot.losses;
          const winRate = totalTrades > 0 ? bot.wins / totalTrades : 0.5;
          const confidenceRiskBoost = 0.5 + finalConfidence;
          const performanceRiskBoost = 0.8 + (winRate - 0.5);
          const modeCap = currentMode === 'REAL' ? 1.15 : 1.45;
          const riskFinal = clamp(aiParams.riskMult * confidenceRiskBoost * performanceRiskBoost * botModel.riskAdjustment, 0.35, modeCap);

          if (account.activeRisk + riskFinal > 5) return;

          const adaptiveAmount = Math.max(
            5,
            Math.round((aiParams.tradeAmount || 10) * (0.75 + finalConfidence) * (currentMode === 'REAL' ? 0.8 : 1))
          );

          const tradeId = Math.random().toString(36).substring(7);
          state.addTrade({
              id: tradeId,
              botId: bot.id,
              botName: bot.name,
              asset: assetName,
              type: signal,
              entryPrice: currentPrice.toFixed(normalizedKey === 'forex' ? 4 : 2),
              sl: `${(0.5 + (1 - finalConfidence)).toFixed(2)}%`,
              tp: `${(0.8 + finalConfidence).toFixed(2)}%`,
              risk: parseFloat(riskFinal.toFixed(2)),
              tradeAmount: adaptiveAmount,
              signalConfidence: parseFloat((finalConfidence * 100).toFixed(1)),
              signalReason: `${reason} | Model:${botModel.profile}`,
              openTime: new Date().toISOString()
          });

          memory.lastDirection = signal;
          memory.lastTradeTime = now;
          memory.confidenceEMA = (memory.confidenceEMA * 0.7) + (finalConfidence * 0.3);
          memory.cooldownUntil = now + (bot.id === 'aggresive' ? 8000 : bot.id === 'moderate' ? 12000 : 18000);

          if (tick % 5 === 0 || finalConfidence > 0.8) {
            state.addIAReport({
              time: new Date().toISOString(),
              msg: `${bot.name}: ${signal} en ${assetName} | Conf ${(finalConfidence * 100).toFixed(0)}% | ${reason} | Perfil ${botModel.profile}`
            });
          }

          // SOLO enviar marcador al gráfico si el asset coincide EXACTAMENTE con el hub visual
          if (activeAsset === normalizedKey) {
            dispatchMarker(normalizedKey, bot.id, bot.color, signal, currentPrice.toFixed(2));
          }
      });
    });

    // --- 5. GESTIÓN DE POSICIONES ACTIVAS ---
    if (account.tradesAbiertos.length > 0) {
        account.tradesAbiertos.forEach(trade => {
            const assetKey = trade.asset.includes('/') ? trade.asset.split('/')[0].toLowerCase() : 'sol';
            const normalizedKey = assetKey === 'sol' ? 'crypto' : (assetKey === 'eur' ? 'forex' : (assetKey === 'aapl' ? 'stocks' : assetKey));
            const livePrice = state.prices[normalizedKey] || parseFloat(trade.entryPrice);
            const entry = parseFloat(trade.entryPrice);
            if (!entry || !livePrice) return;

            const rawMovePct = trade.type === 'LONG'
              ? ((livePrice - entry) / entry)
              : ((entry - livePrice) / entry);

            const openMs = Date.now() - new Date(trade.openTime).getTime();
            const closePrices = (buffers[normalizedKey] || buffers.crypto).map(c => c.close);
            const momentum = detectMicroTrend(closePrices);
            const confidence = (trade.signalConfidence || 60) / 100;
            const tpTarget = 0.004 + (confidence * 0.004); // 0.4% - 0.8%
            const slTarget = -0.0035 - ((1 - confidence) * 0.003); // -0.35% - -0.65%

            const timedOut = openMs > (trade.botId === 'conservative' ? 180000 : 120000);
            const momentumAgainst = (trade.type === 'LONG' && momentum === 'DOWN') || (trade.type === 'SHORT' && momentum === 'UP');

            let resultType = null;
            if (rawMovePct >= tpTarget) resultType = 'TP';
            else if (rawMovePct <= slTarget) resultType = 'SL';
            else if (timedOut && (momentumAgainst || Math.abs(rawMovePct) < 0.0008)) resultType = rawMovePct >= 0 ? 'TIMEOUT_PROFIT' : 'TIMEOUT_CUT';

            if (!resultType) return;

            const bot = state.bots[trade.botId];
            const baseAmount = trade.tradeAmount || bot?.aiParams?.tradeAmount || 10;
            const pnl = baseAmount * rawMovePct * (currentMode === 'REAL' ? 8 : 10);
            state.closeTrade(trade.id, { pnl: parseFloat(pnl.toFixed(2)), resultType });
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
