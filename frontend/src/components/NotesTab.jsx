import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import API from '../api';
import { formatTime } from '../utils';

export default function NotesTab() {
  const { state, showToast } = useApp();
  const { videoList, currentVideoIndex, currentVideoId, sessionId, currentTime } = state;
  const item = videoList?.[currentVideoIndex];
  const [notes, setNotes] = useState([]);
  const [content, setContent] = useState('');

  const load = useCallback(async () => {
    if (!item?.url) return;
    try { setNotes(await API.get('/api/notes?v=' + encodeURIComponent(item.url))); }
    catch { setNotes([]); }
  }, [item]);

  useEffect(() => { load(); }, [load]);

  const add = useCallback(async () => {
    if (!content.trim() || !item?.url) return;
    try {
      await API.post('/api/notes', { videoId: currentVideoId, videoName: item.name, videoUrl: item.url, content: content.trim(), position: currentTime, duration: 0, sessionId });
      setContent('');
      load();
      showToast('Note added', 'success');
    } catch { showToast('Failed to add note', 'error'); }
  }, [content, item, currentVideoId, currentTime, sessionId, load, showToast]);

  const del = useCallback(async (id) => {
    try { await API.delete('/api/notes/' + id); load(); }
    catch { showToast('Failed to delete', 'error'); }
  }, [load, showToast]);

  if (!item) return <p className="text-xs text-white/30">No video selected</p>;

  return (
    <div>
      <div className="flex gap-2 mb-3">
        <input value={content} onChange={e => setContent(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()}
          placeholder="Add a note at current timestamp..." className="flex-1 px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-xs text-white placeholder-white/20 focus:outline-none focus:border-blue-500/50 transition-all"
        />
        <button onClick={add} className="px-4 py-2 bg-gradient-to-r from-blue-600 to-cyan-500 text-white rounded-xl text-xs font-bold hover:shadow-lg hover:shadow-blue-500/20 transition-all">
          <i className="fa-solid fa-plus mr-1"></i>Add
        </button>
      </div>
      {notes.length === 0 ? <p className="text-xs text-white/30">No notes yet</p> : (
        <div className="space-y-1.5">
          {notes.map(n => (
            <div key={n.id} className="flex items-start gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/5 group">
              <div className="flex-1 min-w-0">
                <span className="text-[10px] font-mono text-blue-400/70 font-bold">[{formatTime(n.position)}]</span>
                <p className="text-xs text-white/70 mt-0.5">{n.content}</p>
              </div>
              <button onClick={() => del(n.id)} className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg hover:bg-red-500/20 text-white/30 hover:text-red-400 transition-all">
                <i className="fa-solid fa-trash-can text-xs"></i>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
