import { create } from 'zustand';
import { supabase } from './lib/supabase';

// Estado global para simulador y motor (Versión Q-Elite)
export const useTradingStore = create((set, get) => ({
  // Módulo 4: Entornos y Sincrización
  currentMode: localStorage.getItem('bt_mode') || 'DEMO', 
  isSyncing: false,
  
  // Balances por cuenta con métricas de riesgo senior
  accounts: {
    DEMO: { 
        balanceTotal: 1540, 
        capitalInicial: 1500, 
        pnlDiario: 40, 
        drawdownActual: 0, 
        activeRisk: 0,
        totalExposure: 0,
        tradesAbiertos: [], 
        historialTrades: [] 
    },
    REAL: { 
        balanceTotal: 0, 
        capitalInicial: 0, 
        pnlDiario: 0, 
        drawdownActual: 0, 
        activeRisk: 0,
        totalExposure: 0,
        solBalance: 0, 
        usdcBalance: 0, // Nuevo: Fondeo real USDC
        address: '',    
        tradesAbiertos: [], 
        historialTrades: [] 
    }
  },

  // Mercado y Macro (Senior)
  macroState: 'PROTECCIÓN', // 'PROTECCIÓN' | 'RISK ON' | 'RISK OFF'
  sentimentScore: 50,      // 0 (Extreme Fear) - 100 (Extreme Greed)
  btcCorrelation: 0.85,    // Correlación con BTC (0 a 1)
  volatility: 'MEDIUM',
  marketTick: 0,
  
  // Seguridad y Sesión
  isAuthorized: localStorage.getItem('bt_session') === '52295229', // PIN Guardado localmente para persistencia
  sessionToken: localStorage.getItem('bt_session') || null,
  bridgeStatus: 'OFFLINE', // 'OFFLINE' | 'SYNCING' | 'ONLINE'

  apiKeys: { finnhub: localStorage.getItem('finnhub_key') || '' },
  wsStatus: { crypto: false, forex: false, stocks: false },
  prices: { crypto: 145, btc: 65000, eth: 3500, forex: 1.0850, stocks: 175.50 },
  
  // Bots con Parámetros de IA Activa y HealthScore (Q-Elite Professional)
  bots: {
    gpt_forex: { 
        id: 'gpt_forex', name: 'GPT Analyst (Forex)', active: true, color: '#10a37f',
        wins: 0, losses: 0, pnl: 0, consecutiveLosses: 0,
        healthScore: 10, status: 'activo', statusDetail: 'Consultando modelos...',
        aiParams: { riskMult: 1.0, freqMult: 1.2, tpMult: 1.0, tradeAmount: 5 } 
    },
    neural_trend: { 
        id: 'neural_trend', name: 'Neural Trend (AS)', active: true, color: '#3b82f6',
        wins: 0, losses: 0, pnl: 0, consecutiveLosses: 0,
        healthScore: 10, status: 'activo', statusDetail: 'Analizando EMAs...',
        aiParams: { riskMult: 1.0, freqMult: 1.0, tpMult: 1.0, tradeAmount: 10 } 
    },
    vwap_pro: { 
        id: 'vwap_pro', name: 'VWAP Pro Analyst (AS)', active: true, color: '#ec4899',
        wins: 0, losses: 0, pnl: 0, consecutiveLosses: 0,
        healthScore: 10, status: 'activo', statusDetail: 'Cruzando VWAP...',
        aiParams: { riskMult: 1.0, freqMult: 1.1, tpMult: 1.0, tradeAmount: 10 } 
    },
    scalping: { 
        id: 'scalping', name: 'Bot de Scalping (Q)', active: false, color: '#8b5cf6',
        wins: 0, losses: 0, pnl: 0, consecutiveLosses: 0,
        healthScore: 10, status: 'apagado', statusDetail: 'En espera...',
        aiParams: { riskMult: 1.0, freqMult: 1.0, tpMult: 1.0, tradeAmount: 2 } 
    }
  },
  
  historialIA: [],     
  failsafeTriggered: false,
  failsafeMessage: '',

  // --- ACCIONES CORE ---

  fetchInitialData: async () => {
    set({ isSyncing: true });
    try {
        const { data: accountsData } = await supabase.from('accounts').select('*');
        if (accountsData) {
            const accs = { ...get().accounts };
            accountsData.forEach(acc => {
                if (accs[acc.id]) {
                    accs[acc.id] = { 
                        ...accs[acc.id], 
                        balanceTotal: acc.balance_total, 
                        capitalInicial: acc.capital_inicial, 
                        pnlDiario: acc.pnl_diario, 
                        drawdownActual: acc.drawdown_actual 
                    };
                }
            });
            set({ accounts: accs });
        }

        const { data: botsData } = await supabase.from('bots').select('*');
        if (botsData) {
            const currentBots = { ...get().bots };
            botsData.forEach(b => {
                if (currentBots[b.id]) {
                    currentBots[b.id] = { 
                        ...currentBots[b.id], 
                        active: b.active, wins: b.wins, losses: b.losses, 
                        pnl: b.pnl, consecutiveLosses: b.consecutive_losses,
                        status: b.consecutive_losses >= 3 ? 'apagado' : 'activo'
                    };
                }
            });
            set({ bots: currentBots });
        }

        const { data: tradesData } = await supabase.from('trades').select('*').order('close_time', { ascending: false }).limit(100);
        if (tradesData) {
            const demoTrades = tradesData.filter(t => t.mode === 'DEMO');
            const realTrades = tradesData.filter(t => t.mode === 'REAL');
            set(state => ({
                accounts: {
                    DEMO: { ...state.accounts.DEMO, historialTrades: demoTrades },
                    REAL: { ...state.accounts.REAL, historialTrades: realTrades }
                }
            }));
        }
    } catch (err) {
        console.error("Error cargando datos de Supabase:", err);
    } finally {
        set({ isSyncing: false });
    }
  },

  setMode: (mode) => {
    localStorage.setItem('bt_mode', mode);
    set({ currentMode: mode });
  },

  logout: () => {
    localStorage.removeItem('bt_session');
    set({ isAuthorized: false, sessionToken: null });
  },

  updateBotParams: (botId, params) => set((state) => ({
      bots: {
          ...state.bots,
          [botId]: { ...state.bots[botId], aiParams: { ...state.bots[botId].aiParams, ...params } }
      }
  })),

  setMarketData: (data) => set({ ...data }),
  updatePrices: (newPrices) => set((state) => ({ prices: { ...state.prices, ...newPrices } })),
  
  // Módulo 7: Sincronización Real Solana (Mejorada Fase 8)
  syncRealSolana: async () => {
    const token = get().sessionToken;
    if (!token) return;

    set({ bridgeStatus: 'SYNCING' });
    try {
        const res = await fetch('http://localhost:3001/api/balance', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (!res.ok) throw new Error("Acceso no autorizado al Bridge");
        
        const data = await res.json();
        if (data.sol !== undefined) {
            set(state => ({
                bridgeStatus: 'ONLINE',
                accounts: {
                    ...state.accounts,
                    REAL: { 
                        ...state.accounts.REAL, 
                        balanceTotal: (data.sol * state.prices.crypto) + (data.usdc || 0), 
                        solBalance: data.sol,
                        usdcBalance: data.usdc || 0,
                        address: data.pubkey 
                    }
                }
            }));
        }
    } catch (err) {
        set({ bridgeStatus: 'OFFLINE' });
        console.warn("⚠️ Error Puente Solana:", err.message);
    }
  },

  unlock: async (pin) => {
    try {
        const res = await fetch('http://localhost:3001/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pin })
        });
        const data = await res.json();
        if (data.success) {
            localStorage.setItem('bt_session', pin);
            set({ isAuthorized: true, sessionToken: pin });
            get().syncRealSolana();
            return true;
        }
    } catch (e) { console.error("Error Login:", e); }
    return false;
  },

  executeWithdrawal: async (toAddress, amountSOL) => {
    try {
        const res = await fetch('http://localhost:3001/api/withdraw', {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${get().sessionToken}`
            },
            body: JSON.stringify({ toAddress, amountSOL })
        });
        const data = await res.json();
        if (data.success) {
            get().addIAReport({ time: Date.now(), msg: `💸 RETIRO EXITOSO: ${amountSOL} SOL enviado a ${toAddress.slice(0,6)}...` });
            get().syncRealSolana();
            return true;
        } else {
            throw new Error(data.error);
        }
    } catch (e) {
        get().addIAReport({ time: Date.now(), msg: `❌ ERROR RETIRO: ${e.message}` });
        return false;
    }
  },
  
  addTrade: async (trade) => {
    const mode = get().currentMode;
    // Persistencia
    supabase.from('trades').insert([{
        id: trade.id, bot_id: trade.botId, bot_name: trade.botName,
        asset: trade.asset, type: trade.type, entry_price: parseFloat(trade.entryPrice),
        risk: trade.risk, open_time: trade.openTime, mode: mode
    }]).catch(e => console.error(e));

    set((state) => {
        const account = { ...state.accounts[mode] };
        account.tradesAbiertos = [trade, ...account.tradesAbiertos];
        // Recalcular riesgo activo y exposición
        account.activeRisk = account.tradesAbiertos.reduce((sum, t) => sum + t.risk, 0);
        account.totalExposure = account.tradesAbiertos.length * 20; // Suposición: 20% margen por trade
        return { accounts: { ...state.accounts, [mode]: account } };
    });
  },
  
  closeTrade: async (tradeId, result) => {
    const state = get();
    const mode = state.currentMode;
    const account = { ...state.accounts[mode] };
    const trade = account.tradesAbiertos.find(t => t.id === tradeId);
    if (!trade) return;
    
    const profitLoss = result.pnl; 
    const isWin = result.pnl > 0;
    
    account.balanceTotal += profitLoss;
    account.pnlDiario += profitLoss;
    if (account.capitalInicial > 0) {
        account.drawdownActual = Math.max(0, ((account.capitalInicial - account.balanceTotal) / account.capitalInicial) * 100);
    }
    
    account.tradesAbiertos = account.tradesAbiertos.filter(t => t.id !== tradeId);
    account.activeRisk = account.tradesAbiertos.reduce((sum, t) => sum + t.risk, 0);
    account.totalExposure = account.tradesAbiertos.length * 20;

    const closedTrade = { ...trade, ...result, closeTime: new Date().toISOString() };
    account.historialTrades = [closedTrade, ...account.historialTrades].slice(0, 100);

    const botId = trade.botId;
    const botData = { ...state.bots[botId] };
    botData.wins += isWin ? 1 : 0;
    botData.losses += !isWin ? 1 : 0;
    botData.pnl += profitLoss;
    
    if (!isWin) {
      botData.consecutiveLosses += 1;
      if (botData.consecutiveLosses >= 3) {
          botData.active = false;
          botData.status = 'apagado';
      }
    } else {
      botData.consecutiveLosses = 0;
      botData.status = 'activo';
    }

    // Calcular HealthScore (Simplificado: WinRate * 10)
    const totalTrades = botData.wins + botData.losses;
    botData.healthScore = totalTrades > 0 ? (botData.wins / totalTrades) * 10 : 10;

    // --- RECALCULAR KELLY CRITERION ---
    if (totalTrades >= 5) {
        const winRate = botData.wins / totalTrades;
        const avgWin = botData.pnl / (botData.wins || 1);
        const avgLoss = Math.abs(botData.pnl / (botData.losses || 1));
        const b = avgWin / (avgLoss || 1); // Win/Loss Ratio
        const kelly = winRate - ((1 - winRate) / (b || 1));
        botData.aiParams.riskMult = Math.max(0.5, Math.min(2.5, kelly * 10)); // Mapear a multiplicador 0.5 - 2.5
    }

    // Persistencia remota
    Promise.all([
        supabase.from('trades').update({ close_time: closedTrade.closeTime, pnl: closedTrade.pnl, result_type: closedTrade.resultType }).eq('id', tradeId),
        supabase.from('accounts').update({ balance_total: account.balanceTotal, pnl_diario: account.pnlDiario, drawdown_actual: account.drawdown_actual }).eq('id', mode),
        supabase.from('bots').update({ wins: botData.wins, losses: botData.losses, pnl: botData.pnl, consecutive_losses: botData.consecutiveLosses, active: botData.active }).eq('id', botId)
    ]).catch(e => console.error(e));

    set({ 
      accounts: { ...state.accounts, [mode]: account },
      bots: { ...state.bots, [botId]: botData }
    });
  },

  // Gestión de IA (Ajustes tácticos)
  updateBotParams: (botId, newParams) => set((state) => ({
    bots: { ...state.bots, [botId]: { ...state.bots[botId], aiParams: { ...state.bots[botId].aiParams, ...newParams } } }
  })),

  setBotStatus: (botId, msg) => set((state) => ({
    bots: { ...state.bots, [botId]: { ...state.bots[botId], statusDetail: msg } }
  })),

  depositFunds: async (amount) => {
    const mode = get().currentMode;
    const account = { ...get().accounts[mode] };
    account.balanceTotal += amount;
    account.capitalInicial = account.balanceTotal; 
    account.drawdownActual = 0;
    await supabase.from('accounts').update({ balance_total: account.balanceTotal, capital_inicial: account.capitalInicial, drawdown_actual: 0 }).eq('id', mode);
    set((state) => ({ accounts: { ...state.accounts, [mode]: account } }));
  },

  withdrawFunds: async (amount) => {
    const mode = get().currentMode;
    const account = { ...get().accounts[mode] };
    if (account.balanceTotal < amount) return;
    account.balanceTotal -= amount;
    account.capitalInicial = account.balanceTotal;
    await supabase.from('accounts').update({ balance_total: account.balanceTotal, capital_inicial: account.capitalInicial }).eq('id', mode);
    set((state) => ({ accounts: { ...state.accounts, [mode]: account } }));
  },

  triggerFailsafe: (message) => set({ 
    failsafeTriggered: true, failsafeMessage: message,
    bots: Object.fromEntries(Object.entries(get().bots).map(([k, v]) => [k, { ...v, active: false, status: 'apagado' }]))
  }),

  addIAReport: (report) => set((state) => ({ historialIA: [report, ...state.historialIA].slice(0, 20) })),

  toggleBot: async (botId) => {
    const newStatus = !get().bots[botId].active;
    set((state) => ({ bots: { ...state.bots, [botId]: { ...state.bots[botId], active: newStatus, status: newStatus ? 'activo' : 'apagado' } } }));
    await supabase.from('bots').update({ active: newStatus }).eq('id', botId);
  },

  clearHistory: async () => {
    const mode = get().currentMode;
    if (mode === 'REAL') return; // Bloqueo de seguridad

    set(state => ({
        accounts: {
            ...state.accounts,
            DEMO: {
                ...state.accounts.DEMO,
                balanceTotal: 1500,
                pnlDiario: 0,
                drawdownActual: 0,
                activeRisk: 0,
                totalExposure: 0,
                tradesAbiertos: [],
                historialTrades: []
            }
        },
        historialIA: []
    }));

    // Limpiar Supabase (Demo Only)
    await supabase.from('trades').delete().eq('mode', 'DEMO');
    await supabase.from('accounts').update({ 
        balance_total: 1500, 
        pnl_diario: 0, 
        drawdown_actual: 0 
    }).eq('id', 'DEMO');
  }
}));
