import React, { useCallback } from 'react';
import { useApp } from '../context/AppContext';

export default function LooperTab() {
  const { state, dispatch } = useApp();
  const { pointA, pointB, abEnabled, currentTime } = state;
  const fmt = (t) => { if (t === null || t === undefined) return '--:--'; const m = Math.floor(t / 60); const s = Math.floor(t % 60); return `${m}:${s < 10 ? '0' : ''}${s}`; };
  return (
    <div className="flex items-center gap-4">
      <div className="flex items-center gap-2">
        <button onClick={() => dispatch({ type: 'SET_POINT_A', payload: currentTime })}
          className={`px-3 py-2 rounded-xl text-xs font-bold transition-all border ${pointA !== null ? 'bg-green-500/20 text-green-400 border-green-500/30' : 'bg-white/5 text-white/50 border-white/10 hover:bg-white/10'}`}>
          <i className="fa-solid fa-flag mr-1"></i>A: {fmt(pointA)}
        </button>
        <button onClick={() => dispatch({ type: 'SET_POINT_B', payload: currentTime })}
          className={`px-3 py-2 rounded-xl text-xs font-bold transition-all border ${pointB !== null ? 'bg-red-500/20 text-red-400 border-red-500/30' : 'bg-white/5 text-white/50 border-white/10 hover:bg-white/10'}`}>
          <i className="fa-solid fa-flag-checkered mr-1"></i>B: {fmt(pointB)}
        </button>
      </div>
      <label className="flex items-center gap-2 text-xs text-white/60 cursor-pointer">
        <input type="checkbox" checked={abEnabled} onChange={e => dispatch({ type: 'SET_AB_ENABLED', payload: e.target.checked })}
          className="w-4 h-4 rounded border-white/20 bg-white/5 accent-blue-500" />
        Loop
      </label>
      <button onClick={() => { dispatch({ type: 'SET_POINT_A', payload: null }); dispatch({ type: 'SET_POINT_B', payload: null }); dispatch({ type: 'SET_AB_ENABLED', payload: false }); }}
        className="px-3 py-2 bg-white/5 hover:bg-red-500/20 text-white/50 hover:text-red-400 rounded-xl text-xs transition-all border border-white/10">
        <i className="fa-solid fa-xmark mr-1"></i>Clear
      </button>
    </div>
  );
}
