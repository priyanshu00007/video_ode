import React from 'react';
import { useApp } from '../context/AppContext';

const shortcuts = [
  { key: 'Space', desc: 'Play / Pause' },
  { key: '←', desc: 'Seek -5s' },
  { key: '→', desc: 'Seek +5s' },
  { key: '↑', desc: 'Volume +5%' },
  { key: '↓', desc: 'Volume -5%' },
  { key: 'F', desc: 'Toggle Fullscreen' },
  { key: 'M', desc: 'Toggle Mute' },
  { key: '0–9', desc: 'Seek to 0% – 90%' },
  { key: ',', desc: 'Frame back' },
  { key: '.', desc: 'Frame forward' },
  { key: 'L', desc: 'Toggle Loop' },
  { key: '>', desc: 'Speed up' },
  { key: '<', desc: 'Slow down' },
];

export default function KeyboardShortcutsModal() {
  const { state, dispatch } = useApp();

  if (state.modal !== 'shortcuts') return null;

  const handleClose = () => dispatch({ type: 'SET_MODAL', payload: null });

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60" onClick={handleClose}>
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md mx-4 p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-100"><i className="fa-solid fa-keyboard text-blue-400 mr-2"></i>Keyboard Shortcuts</h2>
          <button onClick={handleClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-all"><i className="fa-solid fa-xmark"></i></button>
        </div>

        <div className="space-y-1">
          {shortcuts.map((s, idx) => (
            <div key={idx} className="flex items-center justify-between py-2 px-3 rounded-lg even:bg-slate-800/30">
              <kbd className="px-2.5 py-1 bg-slate-800 border border-slate-700 rounded-md text-xs font-mono text-blue-400 shadow-sm min-w-[60px] text-center">{s.key}</kbd>
              <span className="text-sm text-slate-300 ml-4">{s.desc}</span>
            </div>
          ))}
        </div>

        <div className="mt-4 p-3 bg-slate-800/30 border border-slate-700/50 rounded-lg text-xs text-slate-500 text-center">
          Press <kbd className="px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-xs font-mono text-slate-400">?</kbd> anytime to show this menu
        </div>
      </div>
    </div>
  );
}
