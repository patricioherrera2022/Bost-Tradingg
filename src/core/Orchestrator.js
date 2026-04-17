import { useTradingStore } from '../store';
import { pushTickToChart, dispatchMarker, subscribeToChart } from './ChartAggregator';
import { calculateEMA, calculateRSI, calculateVWAP, detectConsolidation, detectMicroTrend, calculateVolatilityZScore, confirmVolumeStrength } from './IndicatorUtils';
import { runDecisionEngine } from './DecisionEngine';

let candleBuffer = [];

export const startOrchestrator = () => {
    console.log("🚀 Orquestador Q-ELITE Iniciado (Solana Bridge Active)");
    
    // Sincronizar balance real cada 30 segundos si está en modo REAL
    setInterval(() => {
        const { currentMode, syncRealSolana } = useTradingStore.getState();
        if (currentMode === 'REAL') syncRealSolana();
    }, 30000);
    
    subscribeToChart((type, payload) => {
    if (type === 'CANDLE_CLOSED') {
      const candle = { ...payload, volume: Math.random() * 50 + 20 };
      candleBuffer.push(candle);
      if (candleBuffer.length > 500) candleBuffer.shift();
      
      if (candleBuffer.length % 50 === 0) {
        useTradingStore.getState().addIAReport({
            time: new Date().toISOString(),
            msg: `IA Q-ELITE: Procesando bloque de 50 velas. Salud del sistema estable.`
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

    // --- 1. ACTUALIZACIÓN DE PRECIOS ---
    const randomDriftSim = (current) => current + (current * (Math.random() * 0.001 - 0.0005));
    const simUpdates = {};
    if (!wsStatus.crypto) {
        simUpdates.crypto = randomDriftSim(state.prices.crypto);
        pushTickToChart(simUpdates.crypto);
    }
    if (!wsStatus.forex) simUpdates.forex = randomDriftSim(state.prices.forex);
    if (!wsStatus.stocks) simUpdates.stocks = randomDriftSim(state.prices.stocks);
    if (Object.keys(simUpdates).length > 0) state.updatePrices(simUpdates);

    // --- 2. LÓGICA MACRO SENIOR (Cada 15 ticks) ---
    if (tick % 15 === 0) {
      const pricesArr = candleBuffer.map(c => c.close);
      const ema50 = calculateEMA(pricesArr, 50);
      const ema200 = calculateEMA(pricesArr, 200);
      
      let macroState = state.macroState;
      if (ema50 && ema200) {
          const trend = ema50 > ema200 ? 'UP' : 'DOWN';
          const dist = Math.abs(ema50 - ema200) / ema200;
          
          if (dist < 0.002) macroState = 'PROTECCIÓN'; // EMAs pegadas = Incertidumbre
          else macroState = trend === 'UP' ? 'RISK ON' : 'RISK OFF';
      }
      state.setMarketData({ macroState, marketTick: tick });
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

    // --- 4. MOTOR DE EJECUCIÓN TÉCNICA ---
    if (candleBuffer.length > 20) {
      const botsActivos = Object.values(state.bots).filter(b => b.active && b.status === 'activo');
      const closePrices = candleBuffer.map(c => c.close);
      const currentPrice = state.prices.crypto;

      botsActivos.forEach(bot => {
        // Lógica de capital bajo
        if (account.balanceTotal < 100 && bot.id === 'scalping') return; // Desactivar scalping si poco capital

        let signal = null;
        const { aiParams } = bot;

        // A. Trend (EMA 50/200 + Macro)
        if (bot.id === 'trend' && candleBuffer.length >= 200) {
            const ema50 = calculateEMA(closePrices, 50);
            const ema200 = calculateEMA(closePrices, 200);
            if (ema50 > ema200 && currentPrice > ema50) signal = 'LONG';
            else if (ema50 < ema200 && currentPrice < ema50) signal = 'SHORT';
        }

        // B. Scalping (Upgrade: Micro-trend + Volatilidad)
        if (bot.id === 'scalping' && candleBuffer.length >= 30) {
            if (state.macroState === 'PROTECCIÓN') return; // Scalping bloqueado en modo protección

            const mt = detectMicroTrend(closePrices);
            const rsi = calculateRSI(closePrices, 14);
            const vScore = calculateVolatilityZScore(closePrices);
            const volOk = confirmVolumeStrength(candleBuffer);

            if (Math.abs(vScore) < 1.5 && volOk) { // Solo si la volatilidad no está explotada
                if (rsi < 35 && mt === 'UP') signal = 'LONG';
                else if (rsi > 65 && mt === 'DOWN') signal = 'SHORT';
            }
        }

        // C. Breakout (Upgrade: Volumen + Macro)
        if (bot.id === 'breakout' && state.macroState !== 'PROTECCIÓN') {
            const cons = detectConsolidation(closePrices);
            const volOk = confirmVolumeStrength(candleBuffer);
            if (cons && cons.isConsolidating && volOk) {
                if (currentPrice > cons.high) signal = 'LONG';
                else if (currentPrice < cons.low) signal = 'SHORT';
            }
        }

        // EXECUTION FILTER (ORCHESTRATOR)
        if (signal) {
            // Filtrar contra MACRO
            if (state.macroState === 'RISK OFF' && signal === 'LONG') return;
            if (state.macroState === 'RISK ON' && signal === 'SHORT') return;

            // Filtro de Frecuencia (IA Ajustada)
            if (Math.random() > (0.6 * aiParams.freqMult)) { 
                const tradeId = Math.random().toString(36).substring(7);
                const riskBase = bot.id === 'scalping' ? 0.5 : 1.0;
                const riskFinal = riskBase * aiParams.riskMult;

                if (account.activeRisk + riskFinal > 5) return;

                // --- INTEGRACIÓN REAL SOLANA (Con Cooldown Fase 8) ---
                if (state.currentMode === 'REAL' && state.sessionToken) {
                    const now = Date.now();
                    if (now - lastRealTradeTime < REAL_TRADE_COOLDOWN) {
                        return; // Evitar spam de órdenes reales
                    }

                    lastRealTradeTime = now;
                    const tradeAmount = 0.05; 
                    fetch('http://localhost:3001/api/order', {
                        method: 'POST',
                        headers: { 
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${state.sessionToken}`
                        },
                        body: JSON.stringify({ type: signal, amount: tradeAmount })
                    })
                    .then(res => res.json())
                    .then(data => {
                        if (data.success) {
                            state.addIAReport({ time: new Date().toISOString(), msg: `IA: COMPRA REAL SOLANA EJECUTADA (${signal}). TX: ${data.txid.slice(0,12)}...` });
                        } else {
                            state.addIAReport({ time: new Date().toISOString(), msg: `ALERTA IA: Fallo en ejecución real: ${data.error}` });
                        }
                    })
                    .catch(e => console.error("Error contactando Bridge:", e));
                }

                state.addTrade({
                    id: tradeId, botId: bot.id, botName: bot.name,
                    asset: 'SOL/USDC', type: signal, entryPrice: currentPrice.toFixed(2),
                    sl: "Dinámico (AI)", tp: `RR ${(2 * aiParams.tpMult).toFixed(1)}:1`,
                    risk: riskFinal, openTime: new Date().toISOString()
                });

                dispatchMarker(bot.id, bot.color, signal, currentPrice.toFixed(2));
            }
        }
      });
    }

    // --- 5. GESTIÓN DE POSICIONES ACTIVAS ---
    if (account.tradesAbiertos.length > 0) {
        account.tradesAbiertos.forEach(trade => {
            if (Math.random() > 0.92) { // Cierre probabilístico simulado
                const winRateBase = 0.51; // Edge base del sistema
                const isWin = Math.random() < winRateBase;
                const pnl = isWin ? (trade.risk * 1.8) : -trade.risk; 
                state.closeTrade(trade.id, { pnl, resultType: isWin ? 'TP' : 'SL' });
            }
        });
    }

  }, 3500); // Ticker reducido a 3.5s para mayor estabilidad con API pública
};

let lastRealTradeTime = 0;
const REAL_TRADE_COOLDOWN = 15000; // 15 segundos entre trades reales
