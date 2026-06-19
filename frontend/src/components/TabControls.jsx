import React, { useCallback } from 'react';
import { useApp } from '../context/AppContext';

const tabs = [
  { id: 'tab-notes', label: 'Notes', icon: 'fa-solid fa-note-sticky' },
  { id: 'tab-filters', label: 'Filters', icon: 'fa-solid fa-sliders' },
  { id: 'tab-audio', label: 'Audio & EQ', icon: 'fa-solid fa-music' },
  { id: 'tab-looper', label: 'Looper', icon: 'fa-solid fa-arrows-rotate' },
  { id: 'tab-youtube', label: 'YouTube', icon: 'fa-brands fa-youtube' },
];

export default function TabControls() {
  const { state, dispatch } = useApp();
  const { activeTab } = state;
  return (
    <div className="flex items-center px-2 gap-1 border-b border-white/5 bg-white/[0.02]">
      {tabs.map(t => {
        const a = activeTab === t.id;
        return (
          <button key={t.id} onClick={() => dispatch({ type: 'SET_ACTIVE_TAB', payload: t.id })}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium transition-all relative ${a ? 'text-blue-400' : 'text-white/40 hover:text-white/70'}`}>
            <i className={`${t.icon} text-xs`}></i>
            {t.label}
            {a && <div className="absolute bottom-0 left-2 right-2 h-0.5 bg-gradient-to-r from-blue-500 to-cyan-400 rounded-full"></div>}
          </button>
        );
      })}
    </div>
  );
}
