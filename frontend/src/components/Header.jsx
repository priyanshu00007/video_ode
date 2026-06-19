import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import API from '../api';

const demoStreams = [
  { name: 'Tears of Steel', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4' },
  { name: 'Sintel', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4' },
  { name: 'Big Buck Bunny', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4' },
  { name: 'Elephant Dream', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4' },
];

export default function Header() {
  const { state, dispatch, showToast, addToVideoList, selectVideo } = useApp();
  const { user, onlineCount } = state;
  const fi = useRef(null);
  const st = useRef(null);
  const [sd, setSd] = useState(false);
  const [su, setSu] = useState(false);
  const [sr, setSr] = useState([]);
  const [sv, setSv] = useState('');
  const [ss, setSs] = useState(false);

  const search = useCallback((q) => {
    if (st.current) clearTimeout(st.current);
    if (!q.trim()) { setSr([]); setSs(false); return; }
    st.current = setTimeout(async () => {
      try {
        const d = await API.get('/api/search?q=' + encodeURIComponent(q));
        setSr(d.videos || []);
        setSs(true);
      } catch { setSr([]); }
    }, 300);
  }, []);

  const loadDemo = useCallback((s) => {
    addToVideoList({ name: '[Demo] ' + s.name, url: s.url, isDemo: true, progress: 0 });
    selectVideo((state.videoList?.length || 0));
    setSd(false);
    showToast('Loaded: ' + s.name, 'success');
  }, [addToVideoList, selectVideo, state.videoList, showToast]);

  const handleUpload = useCallback(async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const fd = new FormData();
    fd.append('video', f);
    try {
      const d = await API.upload('/api/upload', fd);
      addToVideoList({ name: f.name, url: d.url, serverUrl: d.url, isDemo: false, progress: 0 });
      showToast('Uploaded: ' + f.name, 'success');
    } catch (err) {
      const url = URL.createObjectURL(f);
      addToVideoList({ name: f.name, url, isDemo: false, progress: 0 });
      showToast('Loaded locally: ' + f.name, 'info');
    }
    fi.current.value = '';
  }, [addToVideoList, showToast]);

  useEffect(() => {
    const c = (e) => { if (!e.target.closest('.search-wrap')) setSs(false); };
    document.addEventListener('click', c);
    return () => document.removeEventListener('click', c);
  }, []);

  return (
    <header className="flex items-center justify-between px-5 py-3 bg-slate-950/90 backdrop-blur-xl border-b border-white/5 z-50">
      <div className="flex items-center gap-2">
        <i className="fa-solid fa-play text-transparent bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-xl"></i>
        <span className="bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent font-extrabold text-lg tracking-tight">VividPlayer</span>
      </div>

      <div className="flex-1 max-w-md mx-4 relative search-wrap">
        <i className="fa-solid fa-search absolute left-3 top-1/2 -translate-y-1/2 text-white/30 text-sm"></i>
        <input
          value={sv} onChange={e => { setSv(e.target.value); search(e.target.value); }}
          placeholder="Search videos, playlists..."
          className="w-full pl-10 pr-4 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder-white/25 focus:outline-none focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/20 transition-all"
        />
        {ss && sr.length > 0 && (
          <div className="absolute top-full mt-2 left-0 right-0 bg-slate-900/95 backdrop-blur-2xl border border-white/10 rounded-2xl overflow-hidden shadow-2xl animate-slideUp z-50">
            {sr.map((v, i) => (
              <div key={i} className="flex items-center gap-3 p-3 hover:bg-white/5 cursor-pointer transition" onClick={() => { addToVideoList({ name: v.name || v.title, url: v.url, isDemo: false, progress: 0 }); setSs(false); setSv(''); showToast('Added: ' + (v.name || v.title), 'success'); }}>
                <i className="fa-solid fa-video text-blue-400/70"></i>
                <span className="text-sm text-white/80 truncate">{v.name || v.title}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2.5">
        <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-green-500/10 border border-green-500/20 text-green-400 text-xs font-medium">
          <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse"></span>
          {onlineCount} Online
        </div>

        <button onClick={() => fi.current.click()} className="p-2.5 rounded-xl hover:bg-white/10 text-white/60 hover:text-white transition-all" title="Upload video">
          <i className="fa-solid fa-cloud-arrow-up text-sm"></i>
        </button>
        <input ref={fi} type="file" accept="video/*" className="hidden" onChange={handleUpload} />

        <div className="relative">
          <button onClick={() => setSd(!sd)} className="flex items-center gap-1.5 px-3 py-2 rounded-xl hover:bg-white/10 text-white/60 hover:text-white transition-all text-sm">
            <i className="fa-solid fa-film"></i> Demo <i className="fa-solid fa-caret-down text-xs"></i>
          </button>
          {sd && (
            <div className="absolute right-0 top-full mt-2 w-64 bg-slate-900/95 backdrop-blur-2xl border border-white/10 rounded-2xl overflow-hidden shadow-2xl animate-slideUp z-50">
              {demoStreams.map((s, i) => (
                <div key={i} onClick={() => loadDemo(s)} className="flex items-center gap-3 p-3 hover:bg-white/5 cursor-pointer transition">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600/30 to-cyan-600/30 flex items-center justify-center text-blue-400">
                    <i className="fa-solid fa-play text-xs"></i>
                  </div>
                  <span className="text-sm text-white/80">{s.name}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="relative">
          {!user ? (
            <button onClick={() => dispatch({ type: 'SET_MODAL', payload: 'auth' })} className="px-4 py-2 bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-cyan-500 text-white rounded-xl text-sm font-semibold transition-all shadow-lg shadow-blue-500/20 hover:shadow-blue-500/30">
              <i className="fa-solid fa-user mr-1.5"></i>Sign In
            </button>
          ) : (
            <>
              <button onClick={() => setSu(!su)} className="flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-white/10 transition-all">
                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center text-white text-xs font-bold">{user.username?.[0]?.toUpperCase()}</div>
                <span className="text-sm text-white/80 hidden sm:block">{user.username}</span>
                <i className="fa-solid fa-caret-down text-xs text-white/50"></i>
              </button>
              {su && (
                <div className="absolute right-0 top-full mt-2 w-52 bg-slate-900/95 backdrop-blur-2xl border border-white/10 rounded-2xl overflow-hidden shadow-2xl animate-slideUp z-50">
                  <div className="px-4 py-3 border-b border-white/5">
                    <p className="text-sm font-semibold text-white">{user.username}</p>
                    <p className="text-xs text-white/50">{user.email}</p>
                  </div>
                  <div onClick={() => { dispatch({ type: 'SET_MODAL', payload: 'profile' }); setSu(false); }} className="flex items-center gap-3 p-3 hover:bg-white/5 cursor-pointer transition">
                    <i className="fa-solid fa-id-card text-blue-400 w-5 text-center"></i>
                    <span className="text-sm text-white/80">Profile & Dashboard</span>
                  </div>
                  <div onClick={() => { dispatch({ type: 'SET_MODAL', payload: 'bookmarks' }); setSu(false); }} className="flex items-center gap-3 p-3 hover:bg-white/5 cursor-pointer transition">
                    <i className="fa-solid fa-bookmark text-cyan-400 w-5 text-center"></i>
                    <span className="text-sm text-white/80">Bookmarks</span>
                  </div>
                  <div onClick={() => { dispatch({ type: 'SET_MODAL', payload: 'playlists' }); setSu(false); }} className="flex items-center gap-3 p-3 hover:bg-white/5 cursor-pointer transition">
                    <i className="fa-solid fa-list text-purple-400 w-5 text-center"></i>
                    <span className="text-sm text-white/80">Playlists</span>
                  </div>
                  <div className="border-t border-white/5"></div>
                  <div onClick={() => { localStorage.removeItem('vivid_jwt'); dispatch({ type: 'LOGOUT' }); setSu(false); showToast('Logged out', 'info'); }} className="flex items-center gap-3 p-3 hover:bg-red-500/10 cursor-pointer transition text-red-400">
                    <i className="fa-solid fa-right-from-bracket w-5 text-center"></i>
                    <span className="text-sm">Logout</span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </header>
  );
}
