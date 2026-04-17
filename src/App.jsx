import React, { useEffect, useState } from 'react';
import { useTradingStore } from './store';
import { startOrchestrator } from './core/Orchestrator';
import { initMarketFeeds, connectFinnhub } from './core/MarketFeeds';
import './core/DecisionEngine'; // Iniciar motor de IA
import LiveChart from './components/LiveChart';
import { Activity, DollarSign, TrendingUp, TrendingDown, AlertTriangle, Cpu, ShieldAlert, BarChart2, Settings, Wifi, Plus, Minus, Wallet, ExternalLink, Zap, Lock } from 'lucide-react';

function App() {
  const store = useTradingStore();
  
  const { 
    currentMode, setMode, accounts,
    macroState, volatility, prices, bots, 
    failsafeTriggered, failsafeMessage, toggleBot, historialIA,
    wsStatus, apiKeys, setApiKey, depositFunds, withdrawFunds,
    fetchInitialData, isSyncing,
    isAuthorized, unlock, executeWithdrawal, bridgeStatus, syncRealSolana
  } = store;

  useEffect(() => {
    fetchInitialData();
    initMarketFeeds();
    startOrchestrator();
    if (isAuthorized) syncRealSolana();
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
                <Lock scale={2} className="text-accent mb-4" />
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

  const account = accounts[currentMode];
  const balanceTotal = account.balanceTotal ?? 0;
  const drawdownActual = account.drawdownActual ?? 0;
  const activeRisk = account.activeRisk ?? 0;
  const totalExposure = account.totalExposure ?? 0;
  const tradesAbiertos = account.tradesAbiertos ?? [];
  const historialTrades = account.historialTrades ?? [];

  const bridgeLEDColor = bridgeStatus === 'ONLINE' ? 'var(--success)' : (bridgeStatus === 'SYNCING' ? 'var(--warning)' : 'var(--danger)');
  const bridgeLabel = bridgeStatus === 'ONLINE' ? 'CONECTADO' : (bridgeStatus === 'SYNCING' ? 'SINCRONIZANDO...' : 'DESCONECTADO');

  return (
    <>
      {isSyncing && (
        <div className="flex-col gap-4" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.9)', zIndex: 99999, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Activity className="text-accent animate-spin" size={48} />
            <span className="text-accent" style={{ fontWeight: 800 }}>SINCRONIZANDO ARQUITECTURA...</span>
        </div>
      )}

      {drawdownActual > 3 && !failsafeTriggered && <div className="defensive-overlay"></div>}
      {failsafeTriggered && <div className="critical-overlay"></div>}

      <div className="glow-overlay"></div>
      <div className="app-container">
        
        {failsafeTriggered && (
          <div className="failsafe-banner" style={{ background: 'var(--accent-danger-red)' }}>
            <ShieldAlert size={24} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '8px' }} />
            SISTEMA TOTALMENTE DETENIDO: {failsafeMessage}
          </div>
        )}

        {drawdownActual > 3 && !failsafeTriggered && (
          <div className="failsafe-banner" style={{ background: 'var(--accent-protect)', color: 'black' }}>
            <Lock size={20} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '8px' }} />
            MODO DEFENSIVO ACTIVO: Riesgo bloqueado por Drawdown {drawdownActual.toFixed(2)}%
          </div>
        )}

        <header className="header-grid">
          <div className="glass-panel flex-col gap-2">
            <div className="flex-between">
              <span className="metric-mini-label">Status Global</span>
              <div className="mode-selector">
                <button className={`mode-btn demo ${currentMode === 'DEMO' ? 'active' : ''}`} onClick={() => setMode('DEMO')}>DEMO</button>
                <button className={`mode-btn real ${currentMode === 'REAL' ? 'active' : ''}`} onClick={() => setMode('REAL')}>REAL</button>
              </div>
            </div>
            
            <div className="flex-between mt-2">
              <span className="text-muted" style={{ fontSize: '0.7rem' }}>CONECTIVIDAD:</span>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                 <span className={`badge ${wsStatus.crypto ? 'badge-active' : 'badge-inactive'}`}>BINANCE</span>
                 <span className="badge" style={{ background: 'rgba(255,255,255,0.03)', border: `1px solid ${bridgeLEDColor}`, color: bridgeLEDColor }}>
                    {bridgeLabel}
                 </span>
              </div>
            </div>

            <div className="flex-col gap-1 mt-2">
              <div className="flex-between">
                <span className="metric-mini-label">Macro Status</span>
                <span className={`macro-badge ${(macroState || 'NEUTRAL') === 'PROTECCIÓN' ? 'macro-protect' : ((macroState || 'NEUTRAL') === 'RISK ON' ? 'macro-on' : 'macro-off')}`}>
                  {macroState || 'NEUTRAL'}
                </span>
              </div>
            </div>
          </div>

          <div className="glass-panel flex-col gap-2">
            <div className="flex-between">
              <span className="metric-mini-label">Capital & Exposición</span>
              <div className="cashier-panel">
                {currentMode === 'DEMO' ? (
                  <>
                    <button className="cash-btn" onClick={() => depositFunds(1000)}><Plus size={16} /></button>
                    <button className="cash-btn" onClick={() => withdrawFunds(500)}><Minus size={16} /></button>
                  </>
                ) : (
                  <button className="btn btn-toggle on" style={{ fontSize: '0.6rem', padding: '4px 8px' }} onClick={() => setShowFundsModal(true)}>
                    GESTIONAR FONDOS
                  </button>
                )}
              </div>
            </div>
            <div className="flex-between" style={{ alignItems: 'flex-end' }}>
                <div className="flex-col">
                    <div className="metric-value" style={{ fontSize: '1.8rem' }}>
                        ${balanceTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </div>
                    {currentMode === 'REAL' && (
                        <div className="flex-col" style={{ gap: '2px' }}>
                            <span style={{ fontSize: '0.75rem', color: 'var(--success)', fontWeight: 700 }}>
                                {(account.solBalance || 0).toFixed(4)} SOL
                            </span>
                            <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                                {(account.usdcBalance || 0).toFixed(2)} USDC
                            </span>
                        </div>
                    )}
                </div>
                <div className="flex-col" style={{ alignItems: 'flex-end' }}>
                    <span className="metric-mini-label">Exposure</span>
                    <span className="metric-mini-value" style={{ color: totalExposure > 40 ? 'var(--warning)' : 'var(--success)' }}>
                        {(totalExposure || 0).toFixed(0)}%
                    </span>
                    {account.address && (
                        <span className="text-muted" style={{ fontSize: '0.6rem', marginTop: '4px' }}>
                            {account.address.slice(0,4)}...{account.address.slice(-4)}
                        </span>
                    )}
                </div>
            </div>
          </div>

          <div className="glass-panel flex-col gap-2">
            <div className="flex-between">
              <span className="metric-mini-label">Gestión de Riesgo</span>
              <Zap size={18} className="text-accent" />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginTop: '0.25rem' }}>
                <div className="flex-col">
                    <span className="metric-mini-label">Active Risk</span>
                    <span className="metric-mini-value" style={{ color: activeRisk > 4 ? 'var(--danger)' : 'var(--accent-main)' }}>
                        {(activeRisk || 0).toFixed(2)}% <small style={{ fontSize: '0.6rem' }}>/ 5%</small>
                    </span>
                </div>
                <div className="flex-col">
                    <span className="metric-mini-label">Drawdown</span>
                    <span className="metric-mini-value" style={{ color: drawdownActual > 3 ? 'var(--danger)' : 'var(--text-main)' }}>
                        -{(drawdownActual || 0).toFixed(2)}%
                    </span>
                </div>
            </div>
          </div>

          <div className="glass-panel flex-col gap-2">
            <div className="flex-between">
              <span className="metric-mini-label">AI Optimization</span>
              <Cpu className="text-success" size={20} />
            </div>
            <div className="flex-between mt-1">
                <div className="flex-col">
                    <span className="metric-mini-label">Confianza</span>
                    <span className="text-success" style={{ fontWeight: 800 }}>88.4%</span>
                </div>
                <div className="flex-col" style={{ alignItems: 'flex-end' }}>
                    <span className="metric-mini-label">Ajustes</span>
                    <span className="text-accent" style={{ fontVariantNumeric: 'tabular-nums' }}>+12 Hoy</span>
                </div>
            </div>
          </div>
        </header>

        <main className="main-grid">
          
          <div className="flex-col gap-4">
            <div className="glass-panel flex-col gap-2" style={{ flex: 1 }}>
              <div className="flex-between mb-4">
                <h3>Agentes Q-Elite</h3>
                <Settings size={18} className="text-muted" />
              </div>
              
              <div style={{ overflowY: 'auto' }}>
                {bots && Object.values(bots).map(bot => (
                  <div key={bot.id} className={`bot-card ${bot.status || 'activo'}`}>
                    <div className="bot-card-status" style={{ backgroundColor: bot.color }}></div>
                    <div className="bot-header">
                      <div className="flex-col">
                        <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>{bot.name}</span>
                        <div className="health-bar-container">
                            <div className="health-bar-fill" style={{ width: `${(bot.healthScore || 0) * 10}%`, background: bot.healthScore > 7 ? 'var(--success)' : (bot.healthScore > 4 ? 'var(--warning)' : 'var(--danger)') }}></div>
                        </div>
                      </div>
                      <button className={`btn btn-toggle ${bot.active ? 'on' : 'off'}`} onClick={() => toggleBot(bot.id)}>
                        {bot.status === 'apagado' ? 'BLOQUEADO' : (bot.active ? 'ON' : 'OFF')}
                      </button>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginTop: '0.75rem', fontSize: '0.75rem' }}>
                      <div className="flex-col">
                          <span className="text-muted">Win Rate:</span>
                          <span style={{ fontWeight: 600 }}>{((bot.wins / (bot.wins + bot.losses || 1)) * 100).toFixed(0)}%</span>
                      </div>
                      <div className="flex-col" style={{ alignItems: 'flex-end' }}>
                          <span className="text-muted">IA Param:</span>
                          <span className="text-accent">x{(bot.aiParams?.riskMult || 1.0).toFixed(1)} R</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex-col gap-4 chart-container">
            <div className="glass-panel flex-col" style={{ flex: 2, padding: '0.5rem', minHeight: '400px' }}>
                <div className="flex-between px-4 py-2">
                    <h3 style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>MERCADO: SOL/USDC</h3>
                    <div className="flex-between gap-4">
                        <span className={`badge ${(macroState || 'NEUTRAL') === 'RISK ON' ? 'badge-active' : 'badge-inactive'}`}>TENDENCIA {macroState || 'NEUTRAL'}</span>
                        <Wifi size={14} className={wsStatus.crypto ? 'text-success' : 'text-danger'} />
                    </div>
                </div>
                <div style={{ flex: 1 }}>
                    <LiveChart />
                </div>
            </div>

            <div className="glass-panel flex-col gap-2" style={{ flex: 1 }}>
                <div className="flex-between mb-2">
                <h3>Gestión de Posiciones</h3>
                <BarChart2 size={18} className="text-accent" />
                </div>
                
                <div className="trade-row trade-header">
                <span>Activo</span>
                <span>Dirección</span>
                <span>Agente</span>
                <span>Riesgo %</span>
                <span>Modo</span>
                <span style={{ textAlign: 'right' }}>PnL</span>
                </div>

                <div style={{ overflowY: 'auto', flex: 1 }}>
                {tradesAbiertos && tradesAbiertos.map(trade => (
                    <div key={trade.id} className="trade-row" style={{ background: 'rgba(99, 102, 241, 0.05)', borderLeft: '2px solid var(--accent-main)' }}>
                        <span style={{ fontWeight: 700 }}>{trade.asset}</span>
                        <span className={trade.type === 'LONG' ? 'text-success' : 'text-danger'}>{trade.type}</span>
                        <span>{trade.botId}</span>
                        <span style={{ color: (trade.risk || 0) > 1 ? 'var(--warning)' : 'inherit' }}>{(trade.risk || 0).toFixed(2)}%</span>
                        <span className="badge badge-active">OPEN</span>
                        <span style={{ textAlign: 'right' }}>...</span>
                    </div>
                ))}
                {historialTrades && historialTrades.map(trade => (
                    <div key={trade.id + trade.closeTime} className="trade-row" style={{ opacity: 0.6 }}>
                        <span>{trade.asset}</span>
                        <span className={trade.type === 'LONG' ? 'text-success' : 'text-danger'}>{trade.type}</span>
                        <span>{trade.botId}</span>
                        <span>{(trade.risk || 0).toFixed(1)}%</span>
                        <span className={trade.resultType === 'TP' ? 'text-success' : 'text-danger'}>{trade.resultType}</span>
                        <span style={{ textAlign: 'right' }} className={(trade.pnl || 0) >= 0 ? 'text-success' : 'text-danger'}>${(trade.pnl || 0).toFixed(2)}</span>
                    </div>
                ))}
                </div>
            </div>
          </div>

          <div className="glass-panel flex-col gap-2">
            <div className="flex-between mb-4">
              <h3>Log de IA Decisiva</h3>
              <div className="badge badge-active">ACTIVA</div>
            </div>
            
            <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
              {historialIA && historialIA.map((log, idx) => (
                <div key={idx} style={{ 
                  padding: '0.8rem', 
                  background: (log.msg || '').includes('ALERTA') ? 'rgba(244, 63, 94, 0.1)' : 'rgba(255,255,255,0.02)', 
                  borderLeft: `2px solid ${(log.msg || '').includes('IA:') ? 'var(--success)' : ((log.msg || '').includes('ALERTA') ? 'var(--danger)' : 'var(--accent-main)')}`,
                  fontSize: '0.75rem'
                }}>
                  <div className="text-muted" style={{ fontSize: '0.6rem', marginBottom: '4px' }}>{new Date(log.time).toLocaleTimeString()}</div>
                  {log.msg}
                </div>
              ))}
            </div>
            
            <div className="mt-4 pt-4" style={{ borderTop: '1px solid rgba(255,255,255,0.05)', display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
                <div className="flex-col">
                    <span className="metric-mini-label">SOL</span>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>${(prices?.crypto || 0).toLocaleString()}</span>
                </div>
                <div className="flex-col">
                    <span className="metric-mini-label">EUR/USD</span>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>{(prices?.forex || 0).toFixed(4)}</span>
                </div>
                <div className="flex-col" style={{ alignItems: 'flex-end' }}>
                    <span className="metric-mini-label">AAPL</span>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>${(prices?.stocks || 0).toFixed(2)}</span>
                </div>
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
