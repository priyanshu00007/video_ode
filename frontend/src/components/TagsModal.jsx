import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { API } from '../api';

const tagColors = [
  { bg: 'bg-blue-900/60', text: 'text-blue-400' },
  { bg: 'bg-purple-900/60', text: 'text-purple-400' },
  { bg: 'bg-green-900/60', text: 'text-green-400' },
  { bg: 'bg-yellow-900/60', text: 'text-yellow-400' },
  { bg: 'bg-pink-900/60', text: 'text-pink-400' },
  { bg: 'bg-cyan-900/60', text: 'text-cyan-400' },
  { bg: 'bg-orange-900/60', text: 'text-orange-400' },
  { bg: 'bg-indigo-900/60', text: 'text-indigo-400' },
];

function getTagColor(index) {
  return tagColors[index % tagColors.length];
}

export default function TagsModal() {
  const { state, dispatch, showToast } = useApp();
  const item = state.videoList[state.currentVideoIndex];
  const [tags, setTags] = useState([]);
  const [newTag, setNewTag] = useState('');
  const [loading, setLoading] = useState(false);

  if (state.modal !== 'tags') return null;

  const handleClose = () => dispatch({ type: 'SET_MODAL', payload: null });

  const fetchTags = useCallback(async () => {
    setLoading(true);
    try {
      const data = await API.get('/api/tags');
      setTags(Array.isArray(data) ? data : data.tags || []);
    } catch {
      setTags([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchTags(); }, [fetchTags]);

  const handleAdd = async () => {
    if (!newTag.trim() || !item || !state.currentVideoId) return;
    try {
      await API.post('/api/tags', { name: newTag.trim(), videoId: state.currentVideoId, videoName: item.name, videoUrl: item.url });
      setNewTag('');
      showToast('Tag added', 'success');
      fetchTags();
    } catch (err) {
      showToast('Failed to add tag: ' + err.message, 'error');
    }
  };

  const handleDelete = async (id) => {
    try {
      await API.delete('/api/tags/' + id);
      showToast('Tag removed', 'info');
      fetchTags();
    } catch {
      showToast('Failed to delete tag', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60" onClick={handleClose}>
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md mx-4 p-6 shadow-2xl max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4 flex-shrink-0">
          <h2 className="text-lg font-bold text-slate-100"><i className="fa-solid fa-tags text-blue-400 mr-2"></i>Tags</h2>
          <button onClick={handleClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-all"><i className="fa-solid fa-xmark"></i></button>
        </div>

        <div className="flex gap-2 mb-4 flex-shrink-0">
          <input type="text" value={newTag} onChange={(e) => setNewTag(e.target.value)} placeholder="New tag name" className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500/50" onKeyDown={(e) => { if (e.key === 'Enter') handleAdd(); }} />
          <button onClick={handleAdd} disabled={!newTag.trim() || !item} className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white text-sm font-medium rounded-lg transition-all"><i className="fa-solid fa-plus text-xs"></i>Add</button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="text-center text-slate-500 text-sm py-8"><i className="fa-solid fa-spinner fa-spin mr-2"></i>Loading...</div>
          ) : tags.length === 0 ? (
            <div className="text-center text-slate-600 text-sm py-8"><i className="fa-solid fa-tags text-2xl mb-2 block opacity-30"></i>No tags yet</div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {tags.map((t, idx) => {
                const c = getTagColor(idx);
                return (
                  <div key={t.id || t._id} className={`group flex items-center gap-1.5 px-3 py-1.5 rounded-full ${c.bg} ${c.text} text-sm`}>
                    <span className="truncate max-w-[120px]">{t.name}</span>
                    <button onClick={() => handleDelete(t.id || t._id)} className="opacity-0 group-hover:opacity-100 hover:text-white transition-all text-xs"><i className="fa-solid fa-xmark"></i></button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
