import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { API } from '../api';
import { formatTime } from '../utils';

export default function ShareModal() {
  const { state, dispatch, showToast } = useApp();
  const item = state.videoList[state.currentVideoIndex];
  const [generatedLink, setGeneratedLink] = useState('');
  const [shares, setShares] = useState([]);
  const [loading, setLoading] = useState(false);

  if (state.modal !== 'share') return null;

  const handleClose = () => dispatch({ type: 'SET_MODAL', payload: null });

  const fetchShares = useCallback(async () => {
    try {
      const data = await API.get('/api/share');
      setShares(Array.isArray(data) ? data : data.shares || []);
    } catch {
      setShares([]);
    }
  }, []);

  useEffect(() => { fetchShares(); }, [fetchShares]);

  const handleGenerate = async () => {
    if (!item) return;
    try {
      const data = await API.post('/api/share', { name: item.name, url: item.url, position: state.currentTime });
      const link = data.url || data.link || window.location.origin + '/shared/' + (data.id || data._id);
      setGeneratedLink(link);
      showToast('Share link generated', 'success');
      fetchShares();
    } catch (err) {
      showToast('Failed to generate link: ' + err.message, 'error');
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(generatedLink);
      showToast('Copied!', 'success');
    } catch {
      showToast('Failed to copy', 'error');
    }
  };

  const handleDeleteShare = async (id) => {
    try {
      await API.delete('/api/share/' + id);
      showToast('Share deleted', 'info');
      fetchShares();
    } catch {
      showToast('Failed to delete share', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60" onClick={handleClose}>
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg mx-4 p-6 shadow-2xl max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4 flex-shrink-0">
          <h2 className="text-lg font-bold text-slate-100"><i className="fa-solid fa-share-nodes text-blue-400 mr-2"></i>Share</h2>
          <button onClick={handleClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-all"><i className="fa-solid fa-xmark"></i></button>
        </div>

        {item && (
          <div className="mb-4 p-3 bg-slate-800/50 border border-slate-700/50 rounded-lg flex-shrink-0">
            <div className="text-sm font-medium text-slate-200 truncate">{item.name}</div>
            <div className="text-xs text-slate-500 mt-1">Position: {formatTime(state.currentTime)}</div>
          </div>
        )}

        <div className="flex-shrink-0 mb-4">
          <button onClick={handleGenerate} disabled={!item} className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white text-sm font-medium rounded-lg transition-all"><i className="fa-solid fa-link mr-2"></i>Generate Link</button>
        </div>

        {generatedLink && (
          <div className="mb-4 p-3 bg-blue-900/20 border border-blue-500/30 rounded-lg flex items-center gap-2 flex-shrink-0">
            <input type="text" value={generatedLink} readOnly className="flex-1 bg-transparent text-sm text-blue-300 font-mono focus:outline-none" />
            <button onClick={handleCopy} className="flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-lg bg-blue-600/20 hover:bg-blue-600/40 text-blue-400 transition-all" title="Copy"><i className="fa-solid fa-copy text-xs"></i></button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-2">
          <div className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-2 flex-shrink-0">Recent Shares</div>
          {loading ? (
            <div className="text-center text-slate-500 text-sm py-4"><i className="fa-solid fa-spinner fa-spin mr-2"></i>Loading...</div>
          ) : shares.length === 0 ? (
            <div className="text-center text-slate-600 text-sm py-4"><i className="fa-solid fa-share-nodes text-lg mb-1 block opacity-30"></i>No shares yet</div>
          ) : (
            shares.map((s) => (
              <div key={s.id || s._id} className="flex items-center gap-3 bg-slate-800/50 border border-slate-700/50 rounded-lg p-3 group">
                <i className="fa-solid fa-link text-slate-500 text-xs flex-shrink-0"></i>
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-slate-300 truncate">{s.name || 'Shared video'}</div>
                  {s.position != null && <div className="text-xs text-slate-500">Position: {formatTime(s.position)}</div>}
                </div>
                <button onClick={() => handleDeleteShare(s.id || s._id)} className="flex-shrink-0 w-7 h-7 flex items-center justify-center rounded hover:bg-red-500/20 text-slate-500 hover:text-red-400 transition-all opacity-0 group-hover:opacity-100"><i className="fa-solid fa-trash-can text-xs"></i></button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
