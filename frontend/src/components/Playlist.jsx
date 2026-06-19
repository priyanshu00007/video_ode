import React, { useState, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { isYoutubeUrl, normalizeYoutubeUrl, getYoutubeId } from '../utils';
import API from '../api';

export default function Playlist() {
  const { state, dispatch, showToast, addToVideoList, removeFromVideoList, selectVideo } = useApp();
  const { videoList, currentVideoIndex } = state;
  const [url, setUrl] = useState('');
  const [drag, setDrag] = useState(false);

  const handleClick = useCallback((e) => {
    const el = e.target.closest('[data-idx]');
    if (!el) return;
    const idx = parseInt(el.dataset.idx);
    if (el.dataset.action === 'del') removeFromVideoList(idx);
    else selectVideo(idx);
  }, [removeFromVideoList, selectVideo]);

  const inject = useCallback(() => {
    const u = url.trim();
    if (!u) { showToast('Paste a video URL first', 'error'); return; }
    const yt = isYoutubeUrl(u);
    const norm = yt ? normalizeYoutubeUrl(u) : u;
    const id = yt ? getYoutubeId(norm) : u.split('/').pop() || u;
    addToVideoList({ url: norm, name: (yt ? '[YouTube] ' : '[URL] ') + decodeURIComponent(id).slice(0, 50), isDemo: false, isYoutube: !!yt, isUrl: true, progress: 0 });
    setUrl('');
    showToast('Added from ' + (yt ? 'YouTube' : 'URL'), 'success');
  }, [url, addToVideoList, showToast]);

  const clearAll = useCallback(() => {
    videoList.forEach(v => { if (!v.isDemo && v.url?.startsWith('blob:')) URL.revokeObjectURL(v.url); });
    dispatch({ type: 'SET_VIDEO_LIST', payload: [] });
    dispatch({ type: 'SET_CURRENT_INDEX', payload: -1 });
    showToast('Playlist cleared', 'info');
  }, [videoList, dispatch, showToast]);

  const handleDrop = useCallback(async (e) => {
    e.preventDefault(); setDrag(false);
    for (const f of Array.from(e.dataTransfer.files)) {
      if (!f.type.startsWith('video/')) continue;
      try {
        const fd = new FormData(); fd.append('video', f);
        const d = await API.upload('/api/upload', fd);
        addToVideoList({ name: f.name, url: d.url, serverUrl: d.url, isDemo: false, progress: 0 });
        showToast('Uploaded: ' + f.name, 'success');
      } catch {
        addToVideoList({ name: f.name, url: URL.createObjectURL(f), isDemo: false, progress: 0 });
        showToast('Loaded: ' + f.name, 'info');
      }
    }
  }, [addToVideoList, showToast]);

  const badge = (item) => {
    if (item.isYoutube) return { text: '<i class="fa-brands fa-youtube mr-0.5"></i>YT', cls: 'bg-red-500/20 text-red-400 border-red-500/30' };
    if (item.isDemo) return { text: 'Demo', cls: 'bg-blue-500/20 text-blue-400 border-blue-500/30' };
    if (item.serverUrl) return { text: 'Saved', cls: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' };
    return { text: 'Local', cls: 'bg-purple-500/20 text-purple-400 border-purple-500/30' };
  };

  return (
    <div className="flex flex-col h-full" onClick={handleClick}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-white/80">
          <i className="fa-solid fa-list-ul text-blue-400"></i> Playlist
          <span className="bg-blue-500/20 text-blue-400 px-2 py-0.5 rounded-full text-[10px] font-bold">{videoList.length}</span>
        </h3>
        {videoList.length > 0 && (
          <button onClick={clearAll} className="text-[11px] text-red-400/70 hover:text-red-400 font-semibold transition">Clear All</button>
        )}
      </div>

      <div className="flex gap-2 px-4 py-3 border-b border-white/5">
        <input value={url} onChange={e => setUrl(e.target.value)} onKeyDown={e => e.key === 'Enter' && inject()}
          placeholder="Paste video URL..." className="flex-1 px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-xs text-white placeholder-white/20 focus:outline-none focus:border-blue-500/50 transition-all"
        />
        <button onClick={inject} className="px-3 py-2 bg-gradient-to-r from-blue-600 to-cyan-500 text-white rounded-xl text-xs font-bold hover:shadow-lg hover:shadow-blue-500/20 transition-all flex items-center gap-1">
          <i className="fa-solid fa-link"></i> Inject
        </button>
      </div>

      {videoList.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-white/30 gap-3 px-4"
          onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={handleDrop}>
          <div className={`w-16 h-16 rounded-2xl flex items-center justify-center text-2xl transition-all ${drag ? 'bg-blue-500/20 border-2 border-dashed border-blue-400 scale-110' : 'bg-white/5'}`}>
            <i className="fa-solid fa-cloud-arrow-up"></i>
          </div>
          <p className="text-sm text-white/40">Playlist is empty</p>
          <p className="text-[11px] text-white/20">Drop video files or paste a URL above</p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1"
          onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={handleDrop}>
          {videoList.map((item, i) => {
            const b = badge(item);
            const active = i === currentVideoIndex;
            return (
              <div key={i} data-idx={i}
                className={`group flex items-center gap-3 p-2.5 rounded-xl transition-all duration-200 cursor-pointer ${active ? 'bg-blue-500/10 border border-blue-500/20 shadow-lg shadow-blue-500/10' : 'hover:bg-white/5 border border-transparent'}`}>
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center relative overflow-hidden flex-shrink-0 ${active ? 'bg-gradient-to-br from-blue-600/30 to-cyan-600/30' : 'bg-white/5'}`}>
                  <i className={`fa-solid fa-play text-xs ${active ? 'text-blue-400 animate-pulse' : 'text-white/40'}`}></i>
                  {(item.progress||0) > 0 && <div className="absolute bottom-0 left-0 h-0.5 bg-gradient-to-r from-blue-500 to-cyan-400 transition-all" style={{width: item.progress + '%'}}></div>}
                </div>
                <div className="flex-1 min-w-0">
                  <p className={`text-xs font-semibold truncate ${active ? 'text-white' : 'text-white/70'}`}>{item.name || 'Untitled'}</p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${b.cls}`} dangerouslySetInnerHTML={{__html: b.text}}></span>
                    {(item.progress||0) > 0 && <span className="text-[9px] text-white/30">{item.progress}%</span>}
                  </div>
                </div>
                <button data-idx={i} data-action="del" className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg hover:bg-red-500/20 text-white/30 hover:text-red-400 transition-all" title="Remove">
                  <i className="fa-solid fa-xmark text-sm"></i>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
