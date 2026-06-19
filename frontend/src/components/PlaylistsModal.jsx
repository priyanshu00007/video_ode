import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { API } from '../api';

export default function PlaylistsModal() {
  const { state, dispatch, showToast } = useApp();
  const [playlists, setPlaylists] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [videos, setVideos] = useState({});

  if (state.modal !== 'playlists') return null;

  const handleClose = () => dispatch({ type: 'SET_MODAL', payload: null });

  const fetchPlaylists = useCallback(async () => {
    setLoading(true);
    try {
      const data = await API.get('/api/playlists');
      setPlaylists(Array.isArray(data) ? data : data.playlists || []);
    } catch {
      setPlaylists([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchPlaylists(); }, [fetchPlaylists]);

  const fetchVideos = async (id) => {
    try {
      const data = await API.get('/api/playlists/' + id + '/videos');
      setVideos((prev) => ({ ...prev, [id]: Array.isArray(data) ? data : data.videos || [] }));
    } catch {
      setVideos((prev) => ({ ...prev, [id]: [] }));
    }
  };

  const toggleExpand = (id) => {
    if (expanded === id) {
      setExpanded(null);
    } else {
      setExpanded(id);
      if (!videos[id]) fetchVideos(id);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await API.post('/api/playlists', { name: name.trim(), description: description.trim() });
      setName('');
      setDescription('');
      showToast('Playlist created', 'success');
      fetchPlaylists();
    } catch (err) {
      showToast('Failed to create playlist: ' + err.message, 'error');
    }
  };

  const handleDelete = async (id) => {
    try {
      await API.delete('/api/playlists/' + id);
      showToast('Playlist deleted', 'info');
      setExpanded((prev) => prev === id ? null : prev);
      fetchPlaylists();
    } catch {
      showToast('Failed to delete playlist', 'error');
    }
  };

  const handlePlayVideo = (video) => {
    dispatch({ type: 'SET_VIDEO_LIST', payload: [{ url: video.url, name: video.name || video.title || 'Untitled', isUrl: true, progress: 0 }] });
    dispatch({ type: 'SET_CURRENT_INDEX', payload: 0 });
    showToast('Playing: ' + (video.name || video.title || 'video'), 'info');
    handleClose();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60" onClick={handleClose}>
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl mx-4 p-6 shadow-2xl max-h-[85vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4 flex-shrink-0">
          <h2 className="text-lg font-bold text-slate-100"><i className="fa-solid fa-list text-blue-400 mr-2"></i>Playlists</h2>
          <button onClick={handleClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-all"><i className="fa-solid fa-xmark"></i></button>
        </div>

        <div className="flex flex-col md:flex-row gap-6 flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto space-y-2">
            {loading ? (
              <div className="text-center text-slate-500 text-sm py-8"><i className="fa-solid fa-spinner fa-spin mr-2"></i>Loading...</div>
            ) : playlists.length === 0 ? (
              <div className="text-center text-slate-600 text-sm py-8"><i className="fa-solid fa-list text-2xl mb-2 block opacity-30"></i>No playlists yet</div>
            ) : (
              playlists.map((p) => (
                <div key={p.id || p._id} className="bg-slate-800/50 border border-slate-700/50 rounded-lg overflow-hidden">
                  <div className="flex items-center gap-3 p-3">
                    <button onClick={() => toggleExpand(p.id || p._id)} className="flex-shrink-0 w-6 h-6 flex items-center justify-center text-slate-500 hover:text-slate-300 transition-all">
                      <i className={`fa-solid fa-chevron-right text-xs transition-transform ${expanded === (p.id || p._id) ? 'rotate-90' : ''}`}></i>
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-slate-200 truncate">{p.name}</div>
                      {p.description && <div className="text-xs text-slate-500 truncate mt-0.5">{p.description}</div>}
                    </div>
                    <div className="text-xs text-slate-500 bg-slate-800 px-2 py-1 rounded">{p.videoCount || p.video_count || 0} videos</div>
                    <button onClick={() => handleDelete(p.id || p._id)} className="flex-shrink-0 w-7 h-7 flex items-center justify-center rounded hover:bg-red-500/20 text-slate-500 hover:text-red-400 transition-all" title="Delete"><i className="fa-solid fa-trash-can text-xs"></i></button>
                  </div>
                  {expanded === (p.id || p._id) && (
                    <div className="border-t border-slate-700/30 p-2 space-y-1">
                      {videos[p.id || p._id]?.length > 0 ? videos[p.id || p._id].map((v, idx) => (
                        <button key={v.id || v._id || idx} onClick={() => handlePlayVideo(v)} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-slate-700/50 text-left transition-all">
                          <i className="fa-solid fa-play text-blue-400 text-xs flex-shrink-0"></i>
                          <span className="text-sm text-slate-300 truncate">{v.name || v.title || 'Untitled'}</span>
                        </button>
                      )) : <div className="text-xs text-slate-500 text-center py-3">No videos in this playlist</div>}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="md:w-64 flex-shrink-0">
            <div className="bg-slate-800/30 border border-slate-700/50 rounded-lg p-4">
              <h3 className="text-sm font-medium text-slate-300 mb-3"><i className="fa-solid fa-plus text-blue-400 mr-1.5"></i>New Playlist</h3>
              <form onSubmit={handleCreate} className="space-y-3">
                <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Playlist name" required className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500/50" />
                <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (optional)" rows={3} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500/50 resize-none" />
                <button type="submit" disabled={!name.trim()} className="w-full py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white text-sm font-medium rounded-lg transition-all">Create</button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
