import React, { useEffect, useState } from 'react';
import { useTradingStore } from './store';
import { startOrchestrator } from './core/Orchestrator';
import { initMarketFeeds, connectFinnhub } from './core/MarketFeeds';
import LiveChart from './components/LiveChart';
import './core/DecisionEngine'; // Iniciar motor de IA
import { Activity, DollarSign, TrendingUp, TrendingDown, AlertTriangle, Cpu, ShieldAlert, BarChart2, Settings, Wifi, Plus, Minus, Wallet, ExternalLink, Zap, Lock } from 'lucide-react';

function App() {
  const store = useTradingStore();
  
  const { 
    currentMode, setMode, accounts,
    macroState, volatility, prices, bots, 
    failsafeTriggered, failsafeMessage, toggleBot, historialIA,
    wsStatus, apiKeys, setApiKey, depositFunds, withdrawFunds,
    fetchInitialData, isSyncing, sentimentScore, btcCorrelation,
    isAuthorized, unlock, logout, executeWithdrawal, bridgeStatus, syncRealSolana
  } = store;

  useEffect(() => {
    const initApp = async () => {
      try {
        await fetchInitialData();
        initMarketFeeds();
        startOrchestrator();
        if (isAuthorized && typeof syncRealSolana === 'function') {
          syncRealSolana();
        }
      } catch (err) {
        console.warn("⚠️ Fallo en arranque táctico:", err);
      }
    };
    initApp();

    // FAILSAFE: Forzar fin de carga después de 2 segundos para evitar pantalla de carga infinita
    const timer = setTimeout(() => {
      if (store.isSyncing) store.setState({ isSyncing: false });
    }, 2000);
    return () => clearTimeout(timer);
  }, [isAuthorized]);

  const [showFundsModal, setShowFundsModal] = useState(false);
  const [withdrawAddress, setWithdrawAddress] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [loginError, setLoginError] = useState('');

  useEffect(() => {
    if (currentMode === 'REAL') document.body.classList.add('mode-real');
    else document.body.classList.remove('mode-real');
  }, [currentMode]);

  const handleLogin = async (e) => {
    e.preventDefault();
    const success = await unlock(pinInput);
    if (!success) setLoginError('PIN INCORRECTO');
  };

  const handleWithdrawalRequest = async () => {
    if (!withdrawAddress || !withdrawAmount) return;
    const success = await executeWithdrawal(withdrawAddress, parseFloat(withdrawAmount));
    if (success) setShowFundsModal(false);
  };

  if (!isAuthorized) {
    return (
        <div className="flex-col gap-6" style={{ position: 'fixed', inset: 0, background: '#0a0a0f', zIndex: 100000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div className="glass-panel text-center p-8" style={{ width: '350px', border: '1px solid var(--accent-main)' }}>
                <Lock size={48} className="text-accent mb-4" />
                <h2 className="mb-4">ACCESO RESTRINGIDO</h2>
                <form onSubmit={handleLogin} className="flex-col gap-4">
                    <input 
                        type="password" 
                        placeholder="INGRESE PIN MAESTRO" 
                        value={pinInput}
                        onChange={(e) => setPinInput(e.target.value)}
                        className="btn" 
                        style={{ background: 'rgba(255,255,255,0.05)', textAlign: 'center', letterSpacing: '8px', fontSize: '1.2rem' }}
                    />
                    {loginError && <span className="text-danger" style={{ fontSize: '0.7rem' }}>{loginError}</span>}
                    <button type="submit" className="btn btn-toggle on" style={{ width: '100%' }}>DESBLOQUEAR SISTEMA</button>
                </form>
            </div>
            <p className="text-muted" style={{ fontSize: '0.7rem' }}>BOST TRADING Q-ELITE v8.0 | PRIVATE ACCESS</p>
        </div>
    );
  }

  const account = accounts?.[currentMode] || accounts?.DEMO || {};
  const balanceTotal = account?.balanceTotal || 0;
  const drawdownActual = account?.drawdownActual || 0;
  const activeRisk = account?.activeRisk || 0;
  const totalExposure = account?.totalExposure || 0;
  const tradesAbiertos = account?.tradesAbiertos || [];
  const historialTrades = account?.historialTrades || [];

  const bridgeLEDColor = bridgeStatus === 'ONLINE' ? 'var(--success)' : (bridgeStatus === 'SYNCING' ? 'var(--warning)' : 'var(--danger)');
  const bridgeLabel = bridgeStatus === 'ONLINE' ? 'CONECTADO' : (bridgeStatus === 'SYNCING' ? 'SINCRONIZANDO...' : 'DESCONECTADO');

  return (
    <>
      {isSyncing && (
        <div className="flex-col gap-4" style={{ position: 'fixed', inset: 0, background: 'rgba(5, 5, 10, 0.95)', zIndex: 99999, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Activity className="text-accent animate-pulse" size={40} />
            <span style={{ fontWeight: 600, fontSize: '0.8rem', letterSpacing: '1px' }}>SINCRONIZANDO SISTEMA...</span>
        </div>
      )}

      {drawdownActual > 3 && !failsafeTriggered && <div className="defensive-overlay"></div>}
      {failsafeTriggered && <div className="critical-overlay"></div>}

      <div className="app-container">
        {failsafeTriggered && (
          <div className="failsafe-banner" style={{ background: 'var(--accent-danger)', color: 'white', padding: '0.75rem', borderRadius: '4px', textAlign: 'center', fontWeight: 600, fontSize: '0.8rem', marginBottom: '1rem' }}>
            <ShieldAlert size={18} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '8px' }} />
            SISTEMA SUSPENDIDO: {failsafeMessage}
          </div>
        )}

        <header className="header-grid">
          <div className="glass-panel flex-col gap-3">
            <div className="flex-between">
                <div className="flex-col">
                    <h1 className="main-logo" style={{ fontSize: '1.2rem' }}>Q-ELITE TERMINAL</h1>
                    <span className="text-muted" style={{ fontSize: '0.6rem', fontWeight: 600 }}>PROFESSIONAL TRADING HUD v8.5</span>
                </div>
                <div className="mode-selector">
                    <button className={`mode-btn ${currentMode === 'DEMO' ? 'active demo' : ''}`} onClick={() => setMode('DEMO')}>SIMULADO</button>
                    <button className={`mode-btn ${currentMode === 'REAL' ? 'active real' : ''}`} onClick={() => setMode('REAL')}>REAL</button>
                </div>
            </div>
            
            <div className="flex-between" style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }}>
                <div className="flex-center gap-4">
                    <div className="flex-center gap-2">
                        <div className={`status-dot ${wsStatus.crypto ? 'pulse-green' : 'pulse-red'}`}></div>
                        <span style={{ fontSize: '0.65rem', fontWeight: 700 }}>FEEDS</span>
                    </div>
                    <div className="flex-center gap-2">
                        <div className={`status-dot ${bridgeStatus === 'ONLINE' ? 'pulse-green' : 'pulse-red'}`}></div>
                        <span style={{ fontSize: '0.65rem', fontWeight: 700 }}>BRIDGE</span>
                    </div>
                </div>
                <button 
                    onClick={logout}
                    className="btn-ghost"
                    style={{ fontSize: '0.6rem' }}
                >
                    LOGOUT
                </button>
            </div>
          </div>

          <div className="glass-panel flex-col gap-2">
            <div className="flex-between">
              <span className="text-muted font-bold" style={{ fontSize: '0.65rem', letterSpacing: '1px' }}>CAPITAL DISPONIBLE</span>
              {currentMode === 'DEMO' ? (
                <div className="flex-center gap-2">
                  <button className="btn-ghost" onClick={() => depositFunds(1000)} style={{ border: 'none' }}>+ FONDO</button>
                </div>
              ) : (
                <button className="btn-ghost" onClick={() => setShowFundsModal(true)}>GESTIONAR</button>
              )}
            </div>
            <div className="flex-between" style={{ alignItems: 'flex-end' }}>
                <div className="metric-value">
                    ${(balanceTotal || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </div>
                <div className="flex-col" style={{ alignItems: 'flex-end' }}>
                    <span className="text-success" style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                        {(account?.solBalance || 0).toFixed(4)} SOL
                    </span>
                    <span className="text-muted" style={{ fontSize: '0.65rem' }}>
                        EXPOSICIÓN: {(totalExposure || 0).toFixed(0)}%
                    </span>
                </div>
            </div>
          </div>

          <div className="glass-panel flex-col gap-2">
            <div className="flex-between">
              <span className="text-muted font-bold" style={{ fontSize: '0.65rem', letterSpacing: '1px' }}>CONTROL DE RIESGO</span>
              <ShieldAlert size={16} className="text-muted" />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="flex-col">
                    <span className="text-muted" style={{ fontSize: '0.6rem' }}>RIESGO ACTIVO</span>
                    <span className="metric-value" style={{ fontSize: '1.2rem', color: activeRisk > 4 ? 'var(--accent-danger)' : 'white' }}>
                        {(activeRisk || 0).toFixed(2)}%
                    </span>
                </div>
                <div className="flex-col">
                    <span className="text-muted" style={{ fontSize: '0.6rem' }}>MAX DRAWDOWN</span>
                    <span className="metric-value" style={{ fontSize: '1.2rem' }}>
                        {(drawdownActual || 0).toFixed(2)}%
                    </span>
                </div>
            </div>
          </div>

          <div className="glass-panel flex-col gap-2">
            <div className="flex-between">
              <span className="text-muted font-bold" style={{ fontSize: '0.65rem', letterSpacing: '1px' }}>ESTADO DEL MERCADO</span>
              <span className={`macro-badge ${(macroState || 'NEUTRAL') === 'PROTECCIÓN' ? 'macro-protect' : ((macroState || 'NEUTRAL') === 'RISK ON' ? 'macro-on' : 'macro-off')}`}>
                  {macroState || 'NEUTRAL'}
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="flex-col">
                    <span className="text-muted" style={{ fontSize: '0.6rem' }}>SENTIMIENTO</span>
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: sentimentScore > 70 ? 'var(--accent-success)' : (sentimentScore < 30 ? 'var(--accent-danger)' : 'white') }}>
                        {sentimentScore > 75 ? 'AVARICIA' : (sentimentScore < 25 ? 'MIEDO' : 'NEUTRAL')} ({Math.round(sentimentScore)})
                    </span>
                </div>
                <div className="flex-col" style={{ alignItems: 'flex-end' }}>
                    <span className="text-muted" style={{ fontSize: '0.6rem' }}>CORRELACIÓN BTC</span>
                    <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                        {(btcCorrelation * 100).toFixed(1)}%
                    </span>
                </div>
            </div>
          </div>
        </header>

        <main className="main-grid">
          
          <div className="flex-col gap-3">
            <div className="glass-panel flex-col gap-3" style={{ flex: 1 }}>
              <div className="flex-between mb-2">
                <h3 style={{ fontSize: '0.8rem' }}>AGENTES INTELIGENTES</h3>
                <Settings size={14} className="text-muted" />
              </div>
              
              <div style={{ overflowY: 'auto' }}>
                {bots && Object.values(bots).map(bot => (
                  <div key={bot.id} className={`bot-card ${bot.status || 'activo'}`} style={{ borderLeft: `2px solid ${bot.color}` }}>
                    <div className="bot-header">
                      <span style={{ fontWeight: 700, fontSize: '0.7rem', color: 'white' }}>{bot.name}</span>
                      <button className={`btn-ghost ${bot.active ? 'on' : 'off'}`} style={{ borderColor: bot.active ? bot.color : 'var(--border-subtle)', color: bot.active ? bot.color : 'var(--text-muted)' }} onClick={() => toggleBot(bot.id)}>
                        {bot.active ? 'ON' : 'OFF'}
                      </button>
                    </div>
                    
                    <div className="flex-col mt-2" style={{ padding: '6px', background: 'rgba(255,255,255,0.03)', borderRadius: '4px' }}>
                        <span style={{ fontSize: '0.65rem', color: 'var(--accent-main)', fontWeight: 700 }}>STATUS:</span>
                        <span style={{ fontSize: '0.65rem', color: 'white', marginTop: '1px' }}>{bot.statusDetail || 'Analizando...'}</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginTop: '0.75rem' }}>
                      <div className="flex-col">
                          <span className="text-muted" style={{ fontSize: '0.6rem' }}>Efectividad:</span>
                          <span style={{ fontSize: '0.7rem', fontWeight: 700 }}>{(((bot?.wins || 0) / ((bot?.wins || 0) + (bot?.losses || 0) || 1)) * 100).toFixed(0)}%</span>
                      </div>
                      <div className="flex-col" style={{ alignItems: 'flex-end' }}>
                          <span className="text-muted" style={{ fontSize: '0.6rem' }}>Riesgo Actual:</span>
                          <span className="text-accent" style={{ fontSize: '0.7rem', fontWeight: 700 }}>x{(bot?.aiParams?.riskMult || 1.0).toFixed(1)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex-col gap-3 chart-container" style={{ flex: 3 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gridTemplateRows: '2fr 1fr', gap: '0.75rem', flex: 1 }}>
                
                {/* Main View */}
                <div className="glass-panel flex-col" style={{ padding: '0.25rem' }}>
                    <div className="flex-between px-3 py-2" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <div className="flex-center gap-2">
                           <BarChart2 size={14} className="text-accent" />
                           <h4 style={{ fontSize: '0.7rem', fontWeight: 700 }}>MERCADO SOLANA (SOL/USDT)</h4>
                        </div>
                        <span className="badge badge-active" style={{ fontSize: '0.6rem' }}>${(prices?.crypto || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                    </div>
                    <div style={{ flex: 1, position: 'relative' }}>
                        <LiveChart asset="crypto" />
                    </div>
                </div>

                {/* Secondaries */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                    <div className="glass-panel flex-col" style={{ padding: '0.25rem' }}>
                        <div className="flex-between px-3 py-1">
                            <h4 style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>FOREX: EUR/USD</h4>
                            <span className="text-success" style={{ fontSize: '0.6rem', fontWeight: 700 }}>{(prices?.forex || 0).toFixed(4)}</span>
                        </div>
                        <div style={{ flex: 1, position: 'relative' }}>
                            <LiveChart asset="forex" />
                        </div>
                    </div>

                    <div className="glass-panel flex-col" style={{ padding: '0.25rem' }}>
                        <div className="flex-between px-3 py-1">
                            <h4 style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>STOCK: AAPL</h4>
                            <span style={{ fontSize: '0.6rem', fontWeight: 700, color: '#a855f7' }}>${(prices?.stocks || 0).toFixed(2)}</span>
                        </div>
                        <div style={{ flex: 1, position: 'relative' }}>
                            <LiveChart asset="stocks" />
                        </div>
                    </div>
                </div>
            </div>

            {/* Position Manager */}
            <div className="glass-panel flex-col gap-2" style={{ height: '240px' }}>
                <div className="flex-between mb-2">
                    <h3 style={{ fontSize: '0.75rem' }}>ORDENES Y POSICIONES</h3>
                    <div className="flex-center gap-2">
                        <span className="badge badge-active" style={{ fontSize: '0.55rem' }}>{tradesAbiertos.length} ACTIVAS</span>
                    </div>
                </div>
                
                <div className="trade-row trade-header">
                    <span>Activo</span>
                    <span>Tipo</span>
                    <span>Agente</span>
                    <span>Riesgo</span>
                    <span>Status</span>
                    <span style={{ textAlign: 'right' }}>P&L</span>
                </div>

                <div style={{ overflowY: 'auto', flex: 1 }}>
                    {tradesAbiertos.length === 0 && historialTrades.length === 0 && (
                        <div className="flex-center flex-col text-muted" style={{ height: '100%', opacity: 0.3 }}>
                            <Activity size={24} />
                            <span style={{ fontSize: '0.65rem', marginTop: '6px' }}>Esperando señales...</span>
                        </div>
                    )}
                    {tradesAbiertos && tradesAbiertos.map(trade => (
                        <div key={trade.id} className="trade-row" style={{ background: 'rgba(59, 130, 246, 0.05)' }}>
                            <span style={{ fontWeight: 700 }}>{trade.asset}</span>
                            <span className={trade.type === 'LONG' ? 'text-success' : 'text-danger'}>{trade.type}</span>
                            <span style={{ fontSize: '0.65rem' }}>{trade.botId}</span>
                            <span>{(trade.risk || 0).toFixed(2)}%</span>
                            <span className="text-success" style={{ fontWeight: 700 }}>LIVE</span>
                            <span style={{ textAlign: 'right' }}>---</span>
                        </div>
                    ))}
                    {historialTrades && historialTrades.slice(0, 10).map(trade => (
                        <div className="trade-row" key={trade.id} style={{ opacity: 0.7 }}>
                            <span style={{ fontWeight: 600 }}>{trade.asset}</span>
                            <span style={{ color: trade.type === 'LONG' ? 'var(--accent-success)' : 'var(--accent-danger)' }}>{trade.type}</span>
                            <span className="text-muted">{trade.botId}</span>
                            <span>{trade.risk}%</span>
                            <span className="text-muted">CERRADA</span>
                            <span style={{ textAlign: 'right', color: (trade.pnl || 0) >= 0 ? 'var(--accent-success)' : 'var(--accent-danger)', fontWeight: 700 }}>
                                ${(trade.pnl || 0) >= 0 ? '+' : ''}{(trade.pnl || 0).toFixed(2)}
                            </span>
                        </div>
                    ))}
                </div>
            </div>
          </div>

          <div className="glass-panel flex-col gap-2">
            <div className="flex-between mb-2">
              <h3 style={{ fontSize: '0.75rem' }}>ANÁLISIS COGNITIVO</h3>
              <div className="badge badge-active">AUTO_PILOT</div>
            </div>
            
            <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {historialIA && historialIA.map((log, idx) => (
                <div key={idx} style={{ 
                  padding: '0.6rem', 
                  background: 'rgba(255,255,255,0.02)', 
                  borderLeft: `2px solid ${(log.msg || '').includes('IA:') ? 'var(--accent-success)' : 'var(--accent-main)'}`,
                  fontSize: '0.65rem'
                }}>
                  <div className="text-muted" style={{ fontSize: '0.55rem', marginBottom: '2px' }}>{new Date(log.time).toLocaleTimeString()}</div>
                  {log.msg}
                </div>
              ))}
            </div>
          </div>

        </main>
      </div>

      {showFundsModal && (
        <div className="flex-col gap-4" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 100001, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div className="glass-panel flex-col gap-4 p-6" style={{ width: '400px', border: '1px solid var(--accent-main)' }}>
                <div className="flex-between">
                    <h3>Gestión de Capital Real</h3>
                    <button className="cash-btn" onClick={() => setShowFundsModal(false)}>X</button>
                </div>
                
                <div style={{ background: 'rgba(255,255,255,0.03)', padding: '1rem', borderRadius: '8px' }}>
                    <span className="metric-mini-label">TU DIRECCIÓN SOLANA (Depósito)</span>
                    <div className="flex-between gap-2 mt-2">
                        <code style={{ fontSize: '0.7rem', color: 'var(--accent-main)' }}>{account.address}</code>
                        <button className="cash-btn" onClick={() => navigator.clipboard.writeText(account.address)}><Wallet size={14}/></button>
                    </div>
                </div>

                <div className="flex-col gap-3 mt-4" style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '1rem' }}>
                    <span className="metric-mini-label">RETIRAR FONDOS (Límite 20 SOL)</span>
                    <input 
                        type="text" 
                        placeholder="Dirección Solfare de destino" 
                        value={withdrawAddress}
                        onChange={(e) => setWithdrawAddress(e.target.value)}
                        className="btn" style={{ textAlign: 'left', fontSize: '0.8rem' }}
                    />
                    <div className="flex-between gap-2">
                        <input 
                            type="number" 
                            placeholder="Monto SOL" 
                            value={withdrawAmount}
                            onChange={(e) => setWithdrawAmount(e.target.value)}
                            className="btn" style={{ flex: 1, textAlign: 'left' }}
                        />
                        <button className="btn btn-toggle on" onClick={handleWithdrawalRequest}>RETIRAR</button>
                    </div>
                </div>
            </div>
        </div>
      )}
    </>
  );
}

export default App;
