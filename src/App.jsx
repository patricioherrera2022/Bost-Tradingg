import React, { useEffect, useState } from 'react';
import { useTradingStore } from './store';
import { startOrchestrator } from './core/Orchestrator';
import { initMarketFeeds } from './core/MarketFeeds';
import LiveChart from './components/LiveChart';
import './core/DecisionEngine';
import { 
  TrendingUp, TrendingDown, Activity, Settings, 
  ShieldAlert, BarChart2, Zap, Lock, User, 
  Menu, Trash2, Clock, DollarSign
} from 'lucide-react';

function App() {
  const store = useTradingStore();
  const { 
    currentMode, setMode, accounts, prices, bots, 
    activeAsset, setState, toggleBot, historialIA,
    isAuthorized, unlock, logout, clearHistory
  } = store;

  // Local state for sidebar/UI
  const [tradeAmount, setTradeAmount] = useState(10);
  const [pinInput, setPinInput] = useState('');
  const [loginError, setLoginError] = useState('');

  useEffect(() => {
    if (isAuthorized) {
      initMarketFeeds();
      startOrchestrator();
    }
  }, [isAuthorized]);

  const handleLogin = async (e) => {
    e.preventDefault();
    const success = await unlock(pinInput);
    if (!success) setLoginError('PIN INCORRECTO');
  };

  if (!isAuthorized) {
    return (
      <div className="flex-col gap-6" style={{ position: 'fixed', inset: 0, background: '#07090e', zIndex: 100000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="glass-panel text-center p-8" style={{ width: '350px' }}>
          <Lock size={48} className="text-accent mb-4" style={{ margin: '0 auto' }} />
          <h2 className="mb-4">PRIVATE ACCESS</h2>
          <form onSubmit={handleLogin} className="flex-col gap-4">
            <input 
              type="password" 
              placeholder="MASTER PIN" 
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              style={{ background: 'rgba(255,255,255,0.05)', border: 'none', padding: '1rem', borderRadius: '8px', color: 'white', textAlign: 'center', letterSpacing: '8px' }}
            />
            {loginError && <span className="text-danger">{loginError}</span>}
            <button type="submit" className="iq-btn higher" style={{ height: '48px', fontSize: '0.8rem' }}>UNLOCK SYSTEM</button>
          </form>
        </div>
      </div>
    );
  }

  const account = accounts?.[currentMode] || accounts?.DEMO || {};
  const tradesAbiertos = account?.tradesAbiertos || [];

  return (
    <div className="app-container">
      {/* --- HEADER --- */}
      <header className="header-v10">
        <div className="flex-center gap-4">
          <div className="flex-col">
            <span style={{ fontWeight: 900, fontSize: '1.2rem', letterSpacing: '-0.5px' }}>Q-ELITE <span className="text-success">V10.1</span></span>
            <span className="text-muted" style={{ fontSize: '0.6rem', fontWeight: 700 }}>PROFESSIONAL ENGINE</span>
          </div>
        </div>

        <div className="flex-center gap-6">
          <div className="mode-toggle">
            <button className={`toggle-btn ${currentMode === 'DEMO' ? 'active' : ''}`} onClick={() => setMode('DEMO')}>DEMO</button>
            <button className={`toggle-btn ${currentMode === 'REAL' ? 'active' : ''}`} onClick={() => setMode('REAL')}>REAL</button>
          </div>
          
          <div className="flex-col" style={{ alignItems: 'flex-end', borderRight: '1px solid rgba(255,255,255,0.1)', paddingRight: '1.5rem' }}>
            <span className="label-mini">DISPONIBLE</span>
            <span style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.5px' }}>
              ${(account?.balanceTotal || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </span>
          </div>

          <div className="flex-center gap-2">
            <button onClick={clearHistory} className="toggle-btn" style={{ background: 'rgba(255, 62, 62, 0.1)', color: 'var(--accent-danger)', border: '1px solid rgba(255, 62, 62, 0.2)' }}>LIMPIAR</button>
            <button onClick={logout} className="toggle-btn" style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}>LOGOUT</button>
          </div>
        </div>
      </header>

      {/* --- SIDEBAR LEFT: ASSETS & BOTS --- */}
      <aside className="sidebar-left">
        <div className="flex-col gap-2">
          <span className="label-mini">Activos Disponibles</span>
          {[
            { id: 'crypto', name: 'SOL/USDT', price: prices?.crypto?.toFixed(2) },
            { id: 'forex', name: 'EUR/USD', price: prices?.forex?.toFixed(4) },
            { id: 'stocks', name: 'AAPL/USD', price: prices?.stocks?.toFixed(2) }
          ].map(asset => (
            <div 
              key={asset.id} 
              className={`asset-tab ${activeAsset === asset.id ? 'active' : ''}`}
              onClick={() => setState({ activeAsset: asset.id })}
            >
              <span style={{ fontSize: '0.75rem', fontWeight: 700 }}>{asset.name}</span>
              <span className="text-success" style={{ fontSize: '0.7rem' }}>{asset.price}</span>
            </div>
          ))}
        </div>

        <div className="flex-col gap-2 mt-4" style={{ flex: 1, borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '1rem' }}>
          <div className="flex-between">
            <span className="label-mini">Agentes Inteligentes</span>
            <div className="badge badge-active" style={{ fontSize: '0.5rem' }}>MULTI-ENGINE</div>
          </div>
          {Object.values(bots).map(bot => (
            <div key={bot.id} className={`bot-pill ${bot.active ? 'on' : ''}`} style={{ borderLeftColor: bot.active ? bot.color : 'transparent' }}>
              <div className="flex-between">
                <span style={{ fontSize: '0.65rem', fontWeight: 800 }}>{bot.name}</span>
                <input 
                  type="checkbox" 
                  checked={bot.active} 
                  onChange={() => toggleBot(bot.id)}
                  style={{ width: '12px', height: '12px' }}
                />
              </div>
              <span style={{ fontSize: '0.6rem', opacity: 0.6 }}>{bot.statusDetail}</span>
            </div>
          ))}
        </div>
        
        <div className="glass-panel" style={{ padding: '0.75rem', fontSize: '0.65rem' }}>
            <div className="flex-between mb-2">
                <span className="label-mini">Análisis Cognitivo</span>
                <Zap size={10} className="text-success pulse" />
            </div>
            <div style={{ height: '120px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                {historialIA && historialIA.slice(0, 10).map((log, i) => (
                    <div key={i} style={{ borderLeft: '1px solid var(--accent-main)', paddingLeft: '5px', fontSize: '0.6rem', color: '#94a3b8' }}>
                        {log.msg}
                    </div>
                ))}
            </div>
        </div>
      </aside>

      {/* --- MAIN CHART --- */}
      <main className="main-viewport">
        <div style={{ position: 'absolute', top: '15px', left: '15px', zIndex: 10, pointerEvents: 'none' }}>
           <h2 style={{ fontSize: '1.5rem', fontWeight: 900, textShadow: '0 2px 10px rgba(0,0,0,0.5)' }}>
            {activeAsset?.toUpperCase()} <span className="text-success">LIVE</span>
           </h2>
        </div>
        <LiveChart asset={activeAsset} />
      </main>

      {/* --- SIDEBAR RIGHT: AI COMMAND CENTER --- */}
      <aside className="sidebar-right">
        <div className="order-panel">
          <div className="control-group" style={{ border: '1px solid var(--accent-main)' }}>
            <span className="label-mini">Estado del Motor</span>
            <div className="flex-between">
                <span style={{ fontSize: '0.9rem', fontWeight: 800 }}>PILOTO AUTOMÁTICO</span>
                <div className="badge badge-active pulse">ACTIVE</div>
            </div>
          </div>

          <div className="control-group">
            <span className="label-mini">Inversión por Trade (Global)</span>
            <div className="flex-between">
                <span style={{ color: 'var(--accent-success)', fontSize: '1.2rem', fontWeight: 800 }}>$</span>
                <input 
                   type="number" 
                   value={tradeAmount} 
                   onChange={(e) => setTradeAmount(e.target.value)}
                   style={{ background: 'none', border: 'none', color: 'white', fontSize: '1.2rem', fontWeight: 800, textAlign: 'right', width: '100%' }}
                />
            </div>
          </div>

          <div className="flex-col gap-3 mt-2">
            <span className="label-mini" style={{ textAlign: 'center' }}>Predisposición de la IA</span>
            <div className={`iq-btn higher ${tradesAbiertos.some(t => t.type === 'LONG') ? '' : 'disabled-iq'}`} style={{ opacity: tradesAbiertos.some(t => t.type === 'LONG') ? 1 : 0.2, cursor: 'default' }}>
               <TrendingUp size={24} />
               <span>Bias Alcista</span>
            </div>
            <div className={`iq-btn lower ${tradesAbiertos.some(t => t.type === 'SHORT') ? '' : 'disabled-iq'}`} style={{ opacity: tradesAbiertos.some(t => t.type === 'SHORT') ? 1 : 0.2, cursor: 'default' }}>
               <TrendingDown size={24} />
               <span>Bias Bajista</span>
            </div>
          </div>
        </div>

        <div className="flex-col gap-2 mt-4" style={{ flex: 1, borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '1rem' }}>
          <span className="label-mini">Posiciones Abiertas ({tradesAbiertos.length})</span>
          <div style={{ overflowY: 'auto' }}>
            {tradesAbiertos.map(trade => (
              <div key={trade.id} className="flex-between p-2 mb-1" style={{ background: 'rgba(255,255,255,0.03)', borderRadius: '4px' }}>
                <div className="flex-col">
                  <span style={{ fontSize: '0.7rem', fontWeight: 800 }}>{trade.asset}</span>
                  <span style={{ fontSize: '0.6rem' }} className={trade.type === 'LONG' ? 'text-success' : 'text-danger'}>{trade.type}</span>
                </div>
                <div className="flex-col" style={{ alignItems: 'flex-end' }}>
                  <span className="pulse text-success" style={{ fontSize: '0.65rem', fontWeight: 800 }}>LIVE</span>
                  <span style={{ fontSize: '0.7rem' }}>${trade.entryPrice}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

export default App;
