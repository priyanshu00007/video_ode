import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { API } from '../api';
import { formatTime } from '../utils';

export default function BookmarksModal() {
  const { state, dispatch, showToast, selectVideo } = useApp();
  const [bookmarks, setBookmarks] = useState([]);
  const [label, setLabel] = useState('');
  const [loading, setLoading] = useState(false);

  const item = state.videoList[state.currentVideoIndex];

  if (state.modal !== 'bookmarks') return null;

  const handleClose = () => dispatch({ type: 'SET_MODAL', payload: null });

  const fetchBookmarks = useCallback(async () => {
    setLoading(true);
    try {
      const data = await API.get('/api/bookmarks');
      setBookmarks(Array.isArray(data) ? data : data.bookmarks || []);
    } catch {
      setBookmarks([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchBookmarks(); }, [fetchBookmarks]);

  const handleSave = async () => {
    if (!item || !state.currentVideoId) return;
    try {
      await API.post('/api/bookmarks', {
        videoId: state.currentVideoId,
        videoName: item.name,
        videoUrl: item.url,
        position: state.currentTime,
        duration: state.duration,
        label: label.trim() || `At ${formatTime(state.currentTime)}`
      });
      setLabel('');
      showToast('Bookmark saved', 'success');
      fetchBookmarks();
    } catch (err) {
      showToast('Failed to save bookmark: ' + err.message, 'error');
    }
  };

  const handleResume = (b) => {
    if (b.videoUrl) {
      dispatch({ type: 'SET_VIDEO_LIST', payload: [{ url: b.videoUrl, name: b.videoName || 'Bookmarked Video', isUrl: true, progress: 0 }] });
      selectVideo(0);
      showToast('Resuming: ' + (b.videoName || 'video'), 'info');
      handleClose();
    }
  };

  const handleDelete = async (id) => {
    try {
      await API.delete('/api/bookmarks/' + id);
      showToast('Bookmark deleted', 'info');
      fetchBookmarks();
    } catch {
      showToast('Failed to delete bookmark', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60" onClick={handleClose}>
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg mx-4 p-6 shadow-2xl max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4 flex-shrink-0">
          <h2 className="text-lg font-bold text-slate-100"><i className="fa-solid fa-bookmark text-blue-400 mr-2"></i>Bookmarks</h2>
          <button onClick={handleClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-all"><i className="fa-solid fa-xmark"></i></button>
        </div>

        {item && state.currentVideoId && (
          <div className="flex gap-2 mb-4 flex-shrink-0">
            <input type="text" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Bookmark label (optional)" className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500/50" onKeyDown={(e) => { if (e.key === 'Enter') handleSave(); }} />
            <button onClick={handleSave} className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium rounded-lg transition-all"><i className="fa-solid fa-plus text-xs"></i>Save Current</button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-2">
          {loading ? (
            <div className="text-center text-slate-500 text-sm py-8"><i className="fa-solid fa-spinner fa-spin mr-2"></i>Loading...</div>
          ) : bookmarks.length === 0 ? (
            <div className="text-center text-slate-600 text-sm py-8"><i className="fa-solid fa-bookmark text-2xl mb-2 block opacity-30"></i>No bookmarks yet</div>
          ) : (
            bookmarks.map((b) => (
              <div key={b.id || b._id} className="flex items-center gap-3 bg-slate-800/50 border border-slate-700/50 rounded-lg p-3 group">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-slate-200 truncate">{b.videoName || b.videoUrl || 'Unknown'}</div>
                  <div className="flex items-center gap-2 mt-1">
                    {b.label && <span className="text-xs text-slate-400 truncate">{b.label}</span>}
                    {b.position != null && <span className="text-xs font-mono text-blue-400 bg-blue-500/10 px-1.5 py-0.5 rounded">{formatTime(b.position)}</span>}
                    {b.duration && <span className="text-xs text-slate-500">/ {formatTime(b.duration)}</span>}
                  </div>
                </div>
                <button onClick={() => handleResume(b)} className="flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-lg bg-blue-600/20 hover:bg-blue-600/40 text-blue-400 transition-all" title="Resume"><i className="fa-solid fa-play text-xs"></i></button>
                <button onClick={() => handleDelete(b.id || b._id)} className="flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-lg hover:bg-red-500/20 text-slate-500 hover:text-red-400 transition-all opacity-0 group-hover:opacity-100" title="Delete"><i className="fa-solid fa-trash-can text-xs"></i></button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
