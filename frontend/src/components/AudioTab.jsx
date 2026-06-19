import React, { useCallback } from 'react';
import { useApp } from '../context/AppContext';

const bands = [
  { key: 'low', label: 'Low', freq: '60 Hz', icon: 'fa-solid fa-wave-square', color: 'from-blue-500 to-cyan-400' },
  { key: 'mid', label: 'Mid', freq: '1 kHz', icon: 'fa-solid fa-chart-line', color: 'from-purple-500 to-pink-400' },
  { key: 'high', label: 'High', freq: '10 kHz', icon: 'fa-solid fa-chart-simple', color: 'from-amber-500 to-red-400' },
];
const defaults = { low: 0, mid: 0, high: 0 };

export default function AudioTab() {
  const { state, dispatch } = useApp();
  const { eqGains } = state;
  return (
    <div>
      <div className="grid grid-cols-3 gap-4">
        {bands.map(b => {
          const val = eqGains?.[b.key] ?? 0;
          return (
            <div key={b.key} className="p-4 rounded-xl bg-white/[0.03] border border-white/5 text-center">
              <i className={`${b.icon} text-white/40 text-sm mb-2`}></i>
              <p className="text-xs font-semibold text-white/80">{b.label}</p>
              <p className="text-[10px] text-white/30 mb-3">{b.freq}</p>
              <div className="h-24 flex items-center justify-center relative mb-3">
                <div className="w-2 h-full bg-white/10 rounded-full relative overflow-hidden">
                  <div className={`absolute bottom-1/2 left-0 w-full rounded-full bg-gradient-to-t ${b.color} transition-all`}
                    style={{ height: Math.abs(val / 40) * 100 + '%', bottom: val >= 0 ? '50%' : `${50 - Math.abs(val / 40) * 50}%`, top: val < 0 ? '50%' : `${50 - (val / 40) * 50}%` }}>
                  </div>
                  <div className="absolute top-1/2 left-0 right-0 h-[1px] bg-white/20"></div>
                </div>
              </div>
              <input type="range" min="-20" max="20" value={val} onChange={e => dispatch({ type: 'SET_EQ', payload: { [b.key]: parseFloat(e.target.value) } })}
                className="w-full h-1 appearance-none bg-white/10 rounded-full [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-gradient-to-r [&::-webkit-slider-thumb]:from-blue-400 [&::-webkit-slider-thumb]:to-cyan-400"
              />
              <p className="mt-1.5 text-sm font-mono font-bold text-white/80">{val > 0 ? '+' : ''}{val} dB</p>
            </div>
          );
        })}
      </div>
      <button onClick={() => dispatch({ type: 'SET_EQ', payload: defaults })} className="mt-3 px-4 py-2 bg-white/5 hover:bg-white/10 text-white/60 hover:text-white rounded-xl text-xs font-medium transition-all border border-white/10">
        <i className="fa-solid fa-rotate-left mr-1.5"></i>Reset EQ
      </button>
    </div>
  );
}
