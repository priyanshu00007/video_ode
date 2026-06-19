import React, { useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';

const styles = { success: 'border-green-500/30 text-green-300', error: 'border-red-500/30 text-red-300', info: 'border-blue-500/30 text-blue-300' };
const icons = { success: 'fa-solid fa-check-circle', error: 'fa-solid fa-circle-exclamation', info: 'fa-solid fa-circle-info' };

export default function Toast() {
  const { state, dispatch } = useApp();
  const { toasts } = state;
  if (!toasts?.length) return null;
  return (
    <div className="fixed bottom-6 right-6 z-[100] flex flex-col gap-3 max-w-sm w-full pointer-events-none">
      {toasts.map(t => (
        <div key={t.id} onClick={() => dispatch({ type: 'REMOVE_TOAST', payload: t.id })}
          className={`pointer-events-auto cursor-pointer flex items-center gap-3 px-5 py-3.5 rounded-2xl bg-slate-900/90 backdrop-blur-xl border shadow-2xl animate-slideInRight hover:scale-[1.02] transition-all ${styles[t.type] || styles.info}`}>
          <i className={`${icons[t.type] || icons.info} text-lg flex-shrink-0`}></i>
          <span className="text-sm font-medium flex-1">{t.message}</span>
          <i className="fa-solid fa-xmark text-white/30 hover:text-white/60 transition-colors text-sm flex-shrink-0"></i>
        </div>
      ))}
    </div>
  );
}
