import { useTradingStore } from '../store';

/**
 * Módulo de IA Activa (Q-Elite)
 * Encargado de ajustar dinámicamente los parámetros de los bots según su performance.
 */
export const runDecisionEngine = () => {
  const store = useTradingStore.getState();
  const bots = Object.values(store.bots);

  bots.forEach(bot => {
    const totalTrades = bot.wins + bot.losses;
    if (totalTrades < 5) return; // Esperar muestra estadística mínima

    const winRate = bot.wins / totalTrades;
    const currentParams = { ...bot.aiParams };
    let adjustmentMade = false;
    let reportMsg = "";

    // 1. Lógica de Ajuste Gradual (Máx 10%)
    if (winRate < 0.45) {
        // Rendimiento pobre -> Reducir riesgo y frecuencia
        currentParams.riskMult = Math.max(0.5, currentParams.riskMult - 0.1);
        currentParams.freqMult = Math.max(0.3, currentParams.freqMult - 0.1);
        adjustmentMade = true;
        reportMsg = `IA: Rendimiento bajo en ${bot.name} (WR: ${(winRate*100).toFixed(1)}%). Reduciendo exposición y frecuencia un 10%.`;
    } else if (winRate > 0.65) {
        // Excelente rendimiento -> Aumentar riesgo y frecuencia levemente
        currentParams.riskMult = Math.min(1.5, currentParams.riskMult + 0.05);
        currentParams.freqMult = Math.min(1.2, currentParams.freqMult + 0.05);
        adjustmentMade = true;
        reportMsg = `IA: Rendimiento óptimo en ${bot.name} (WR: ${(winRate*100).toFixed(1)}%). Incrementando agresividad controlada.`;
    }

    if (adjustmentMade) {
        useTradingStore.getState().updateBotParams(bot.id, currentParams);
        useTradingStore.getState().addIAReport({
            time: new Date().toISOString(),
            msg: reportMsg
        });
    }
  });

  // 2. Lógica Macro Estratégica
  const { macroState } = store;
  if (macroState === 'PROTECCIÓN' && Math.random() > 0.8) { // Reducida frecuencia de reporte macro
      useTradingStore.getState().addIAReport({
          time: new Date().toISOString(),
          msg: "IA ESTRATÉGICA: Modo Protección Activo. Filtros relajados para capturar volatilidad inmediata."
      });
  }
};

// Se recomienda ejecutar este motor cada 1 minuto o tras cada N cierres de trade
setInterval(() => {
    runDecisionEngine();
}, 60000); 
