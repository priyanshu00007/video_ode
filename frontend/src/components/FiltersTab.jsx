import React, { useCallback } from 'react';
import { useApp } from '../context/AppContext';

const filters = [
  { key: 'brightness', label: 'Brightness', min: 0, max: 200, unit: '%', icon: 'fa-solid fa-sun' },
  { key: 'contrast', label: 'Contrast', min: 0, max: 200, unit: '%', icon: 'fa-solid fa-circle-half-stroke' },
  { key: 'saturation', label: 'Saturation', min: 0, max: 200, unit: '%', icon: 'fa-solid fa-droplet' },
  { key: 'blur', label: 'Blur', min: 0, max: 10, step: 0.1, unit: 'px', icon: 'fa-solid fa-eye-slash' },
  { key: 'grayscale', label: 'Grayscale', min: 0, max: 100, unit: '%', icon: 'fa-solid fa-equals' },
  { key: 'sepia', label: 'Sepia', min: 0, max: 100, unit: '%', icon: 'fa-solid fa-camera-retro' },
];
const defaults = { brightness: 100, contrast: 100, saturation: 100, blur: 0, grayscale: 0, sepia: 0 };

export default function FiltersTab() {
  const { state, dispatch } = useApp();
  const { filters: vals } = state;
  const set = useCallback((k, v) => dispatch({ type: 'SET_FILTERS', payload: { [k]: v } }), [dispatch]);
  return (
    <div>
      <div className="grid grid-cols-2 gap-4">
        {filters.map(f => (
          <div key={f.key} className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/5">
            <i className={`${f.icon} text-blue-400/70 w-5 text-center text-sm`}></i>
            <div className="flex-1">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-white/60">{f.label}</span>
                <span className="text-white/80 font-mono font-bold">{vals?.[f.key] ?? defaults[f.key]}{f.unit}</span>
              </div>
              <input type="range" min={f.min} max={f.max} step={f.step || 1} value={vals?.[f.key] ?? defaults[f.key]}
                onChange={e => set(f.key, parseFloat(e.target.value))} className="w-full h-1 appearance-none bg-white/10 rounded-full [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-gradient-to-r [&::-webkit-slider-thumb]:from-blue-400 [&::-webkit-slider-thumb]:to-cyan-400"
              />
            </div>
          </div>
        ))}
      </div>
      <button onClick={() => dispatch({ type: 'SET_FILTERS', payload: defaults })} className="mt-3 px-4 py-2 bg-white/5 hover:bg-white/10 text-white/60 hover:text-white rounded-xl text-xs font-medium transition-all border border-white/10">
        <i className="fa-solid fa-rotate-left mr-1.5"></i>Reset All
      </button>
    </div>
  );
}
