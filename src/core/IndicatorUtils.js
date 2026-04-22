/**
 * Motor de Cálculo Técnico - Bost Trading (Versión Q-Elite)
 * Implementación manual de indicadores para máxima ligereza y filtros avanzados.
 */

// 1. Media Móvil Exponencial (EMA)
export const calculateEMA = (prices, period) => {
  if (prices.length < period) return null;
  const k = 2 / (period + 1);
  let ema = prices.slice(0, period).reduce((acc, p) => acc + p, 0) / period;
  for (let i = period; i < prices.length; i++) {
    ema = prices[i] * k + ema * (1 - k);
  }
  return ema;
};

// 2. Índice de Fuerza Relativa (RSI)
export const calculateRSI = (prices, period = 14) => {
  if (prices.length < period + 1) return null;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = prices[i] - prices[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  for (let i = period + 1; i < prices.length; i++) {
    const diff = prices[i] - prices[i - 1];
    const gain = diff >= 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - (100 / (1 + rs));
};

// 3. Precio Promedio Ponderado por Volumen (VWAP)
export const calculateVWAP = (candles) => {
  if (candles.length === 0) return null;
  let totalTypicalPriceVolume = 0;
  let totalVolume = 0;
  candles.forEach(candle => {
    const typicalPrice = (candle.high + candle.low + candle.close) / 3;
    const volume = candle.volume || 1;
    totalTypicalPriceVolume += typicalPrice * volume;
    totalVolume += volume;
  });
  return totalTypicalPriceVolume / totalVolume;
};

// 4. Detector de Rango (Consolidación)
export const detectConsolidation = (prices, period = 20) => {
    if (prices.length < period) return null;
    const slice = prices.slice(-period);
    const max = Math.max(...slice);
    const min = Math.min(...slice);
    const range = (max - min) / min;
    return { isConsolidating: range < 0.005, high: max, low: min };
};

// --- FILTROS Q-ELITE ---

/**
 * Detecta micro-tendencia inmediata (Soporte para Scalper)
 */
export const detectMicroTrend = (prices, shortPeriod = 9, longPeriod = 21) => {
    if (prices.length < longPeriod) return 'NEUTRAL';
    const emaShort = calculateEMA(prices, shortPeriod);
    const emaLong = calculateEMA(prices, longPeriod);
    if (emaShort > emaLong) return 'UP';
    if (emaShort < emaLong) return 'DOWN';
    return 'NEUTRAL';
};

/**
 * Calcula Z-Score de Volatilidad para evitar mercados "rotos"
 */
export const calculateVolatilityZScore = (prices, period = 30) => {
    if (prices.length < period) return 0;
    const currentPrice = prices[prices.length - 1];
    const mean = prices.slice(-period).reduce((a, b) => a + b, 0) / period;
    const variance = prices.slice(-period).reduce((a, b) => a + Math.pow(b - mean, 2), 0) / period;
    const stdDev = Math.sqrt(variance);
    return stdDev === 0 ? 0 : (currentPrice - mean) / stdDev;
};

/**
 * Confirmación de Volumen para Scalping
 */
export const confirmVolumeStrength = (candles, period = 10) => {
    if (candles.length < period) return false;
    const currentVolume = candles[candles.length - 1].volume || 1;
    const avgVolume = candles.slice(-period).reduce((a, b) => a + (b.volume || 1), 0) / period;
    return currentVolume > avgVolume * 1.2; // 20% más volumen que el promedio
};

/**
 * 4. Detecta Fair Value Gaps (FVG) - Desequilibrios institucionales
 */
export const detectFVG = (candles) => {
    if (candles.length < 3) return null;
    const c1 = candles[candles.length - 3];
    const c2 = candles[candles.length - 2];
    const c3 = candles[candles.length - 1];

    // FVG Alcista: El Low de c3 es mayor que el High de c1
    if (c3.low > c1.high) {
        return { type: 'BULLISH', top: c3.low, bottom: c1.high, size: c3.low - c1.high };
    }
    // FVG Bajista: El High de c3 es menor que el Low de c1
    if (c3.high < c1.low) {
        return { type: 'BEARISH', top: c1.low, bottom: c3.high, size: c1.low - c3.high };
    }
    return null;
};

/**
 * 5. Detecta Order Blocks (OB) - Zonas de alta liquidez
 */
export const detectOrderBlocks = (candles, period = 20) => {
    if (candles.length < period) return [];
    const obs = [];
    // Simplificación: Última vela contraria antes de un movimiento fuerte
    for (let i = candles.length - period; i < candles.length - 5; i++) {
        const c1 = candles[i];
        const next3 = candles.slice(i + 1, i + 4);
        const move = next3[2].close - c1.close;
        const movePercent = Math.abs(move) / c1.close;

        if (movePercent > 0.005) { // Movimiento fuerte
            obs.push({
                type: move > 0 ? 'BULLISH_OB' : 'BEARISH_OB',
                price: c1.close,
                high: c1.high,
                low: c1.low,
                time: c1.time
            });
        }
    }
    return obs.slice(-2); // Solo retornamos los 2 más recientes
};

/**
 * 6. RSI Adaptativo (Volatility Adjusted)
 */
export const calculateAdaptiveRSI = (prices, volatilityScore) => {
    const baseRSI = calculateRSI(prices, 14);
    if (!baseRSI) return null;
    
    // Si la volatilidad es alta, expandimos los límites para evitar falsos positivos
    const thresholdHigh = 70 + (volatilityScore * 5);
    const thresholdLow = 30 - (volatilityScore * 5);
    
    return {
        value: baseRSI,
        isOverbought: baseRSI > thresholdHigh,
        isOversold: baseRSI < thresholdLow,
        thresholdHigh,
        thresholdLow
    };
};

/**
 * 7. Promedio de Rango Verdadero (ATR)
 * Mide la volatilidad para el Trailing Stop.
 */
export const calculateATR = (candles, period = 14) => {
    if (candles.length < period + 1) return null;
    
    // 1. Calcular True Ranges
    const trs = [];
    for (let i = 1; i < candles.length; i++) {
        const h = candles[i].high;
        const l = candles[i].low;
        const pc = candles[i - 1].close;
        const tr = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
        trs.push(tr);
    }
    
    // 2. Simple Moving Average del TR para el periodo inicial
    if (trs.length < period) return null;
    let atr = trs.slice(0, period).reduce((a, b) => a + b, 0) / period;
    
    // 3. Wilder's Smoothing (Versión TradingView)
    for (let i = period; i < trs.length; i++) {
        atr = (atr * (period - 1) + trs[i]) / period;
    }
    
    return atr;
};

/**
 * 8. Detector de Cruces (Crossover / Crossunder)
 */
export const detectCrossover = (seriesA, seriesB) => {
    if (seriesA.length < 2 || seriesB.length < 2) return null;
    
    const currA = seriesA[seriesA.length - 1];
    const prevA = seriesA[seriesA.length - 2];
    const currB = seriesB[seriesB.length - 1];
    const prevB = seriesB[seriesB.length - 2];
    
    // Crossover: A cruza por encima de B
    if (prevA <= prevB && currA > currB) return 'CROSSOVER';
    // Crossunder: A cruza por debajo de B
    if (prevA >= prevB && currA < currB) return 'CROSSUNDER';
    
    return 'NONE';
};
