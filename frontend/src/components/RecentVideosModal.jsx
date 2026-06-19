import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { API } from '../api';
import { formatTime } from '../utils';

export default function RecentVideosModal() {
  const { state, dispatch, showToast } = useApp();
  const [localHistory, setLocalHistory] = useState([]);
  const [serverHistory, setServerHistory] = useState([]);
  const [loading, setLoading] = useState(false);

  if (state.modal !== 'recent') return null;

  const handleClose = () => dispatch({ type: 'SET_MODAL', payload: null });

  const loadLocalHistory = useCallback(() => {
    try {
      const raw = localStorage.getItem('vividplayer_history');
      const parsed = raw ? JSON.parse(raw) : [];
      setLocalHistory(Array.isArray(parsed) ? parsed : []);
    } catch {
      setLocalHistory([]);
    }
  }, []);

  const fetchServerHistory = useCallback(async () => {
    setLoading(true);
    try {
      const data = await API.get('/api/videos/recent');
      setServerHistory(Array.isArray(data) ? data : data.videos || []);
    } catch {
      setServerHistory([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLocalHistory();
    fetchServerHistory();
  }, [loadLocalHistory, fetchServerHistory]);

  const handlePlay = (v) => {
    dispatch({ type: 'SET_VIDEO_LIST', payload: [{ url: v.url, name: v.name || v.title || 'Recent Video', isUrl: true, progress: 0 }] });
    dispatch({ type: 'SET_CURRENT_INDEX', payload: 0 });
    showToast('Playing: ' + (v.name || v.title || 'video'), 'info');
    handleClose();
  };

  const handleClearHistory = () => {
    localStorage.removeItem('vividplayer_history');
    setLocalHistory([]);
    showToast('History cleared', 'info');
  };

  const combined = [
    ...serverHistory.map((v) => ({ ...v, source: 'server' })),
    ...localHistory.map((v) => ({ ...v, source: 'local' })),
  ];

  const seen = new Set();
  const deduped = [];
  for (const v of combined) {
    const key = v.url || v.id || v._id || v.name;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(v);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60" onClick={handleClose}>
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg mx-4 p-6 shadow-2xl max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4 flex-shrink-0">
          <h2 className="text-lg font-bold text-slate-100"><i className="fa-solid fa-clock-rotate-left text-blue-400 mr-2"></i>Recent Videos</h2>
          <button onClick={handleClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-all"><i className="fa-solid fa-xmark"></i></button>
        </div>

        <div className="flex items-center justify-between mb-3 flex-shrink-0">
          <span className="text-xs text-slate-500">{deduped.length} videos</span>
          <button onClick={handleClearHistory} className="text-xs text-red-400 hover:text-red-300 transition-all"><i className="fa-solid fa-trash-can mr-1"></i>Clear History</button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2">
          {loading && serverHistory.length === 0 && localHistory.length === 0 ? (
            <div className="text-center text-slate-500 text-sm py-8"><i className="fa-solid fa-spinner fa-spin mr-2"></i>Loading...</div>
          ) : deduped.length === 0 ? (
            <div className="text-center text-slate-600 text-sm py-8"><i className="fa-solid fa-clock-rotate-left text-2xl mb-2 block opacity-30"></i>No recent videos</div>
          ) : (
            deduped.map((v, idx) => {
              const dateStr = v.watchedAt || v.createdAt || v.date || v.timestamp;
              return (
                <div key={v.id || v._id || idx} className="flex items-center gap-3 bg-slate-800/50 border border-slate-700/50 rounded-lg p-3 group hover:border-slate-600/50 transition-all">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-slate-200 truncate">{v.name || v.title || 'Unknown'}</div>
                    {dateStr && <div className="text-xs text-slate-500 mt-0.5">{new Date(dateStr).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>}
                    {v.position != null && <div className="text-xs font-mono text-slate-500 mt-0.5">Position: {formatTime(v.position)}</div>}
                    <div className="text-[10px] text-slate-600 mt-0.5">{v.source === 'server' ? 'Server' : 'Local'}</div>
                  </div>
                  <button onClick={() => handlePlay(v)} className="flex-shrink-0 w-9 h-9 flex items-center justify-center rounded-lg bg-blue-600/20 hover:bg-blue-600/40 text-blue-400 transition-all" title="Play"><i className="fa-solid fa-play text-xs"></i></button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
