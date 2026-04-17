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
