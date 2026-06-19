import React, { useEffect, useRef } from 'react';
import { useApp } from './context/AppContext';
import { API } from './api';
import { io } from 'socket.io-client';
import Header from './components/Header';
import VideoPlayer from './components/VideoPlayer';
import Playlist from './components/Playlist';
import TabControls from './components/TabControls';
import NotesTab from './components/NotesTab';
import FiltersTab from './components/FiltersTab';
import AudioTab from './components/AudioTab';
import LooperTab from './components/LooperTab';
import YouTubeTab from './components/YouTubeTab';
import Toast from './components/Toast';
import AuthModal from './components/AuthModal';
import ProfileModal from './components/ProfileModal';
import BookmarksModal from './components/BookmarksModal';
import PlaylistsModal from './components/PlaylistsModal';
import ShareModal from './components/ShareModal';
import TagsModal from './components/TagsModal';
import RecentVideosModal from './components/RecentVideosModal';
import KeyboardShortcutsModal from './components/KeyboardShortcutsModal';

export default function App() {
  const { state, dispatch } = useApp();
  const wsRef = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const sess = await API.post('/api/sessions', {});
        dispatch({ type: 'SET_SESSION', payload: sess.sessionId });
        window._sessionId = sess.sessionId;
        const token = localStorage.getItem('vivid_jwt');
        if (token) {
          try {
            const me = await API.get('/api/auth/me');
            dispatch({ type: 'SET_USER', payload: { user: me.user, token } });
          } catch { localStorage.removeItem('vivid_jwt'); }
        }
      } catch (e) { console.warn('Session init failed:', e); }
    })();
  }, [dispatch]);

  useEffect(() => {
    if (!state.sessionId) return;
    let socket;
    try {
      socket = io(window.location.origin, { transports: ['websocket', 'polling'] });
      socket.on('connect', () => socket.emit('user:join', { sessionId: state.sessionId, username: state.user?.username || 'Guest' }));
      socket.on('users:count', (count) => dispatch({ type: 'SET_ONLINE_COUNT', payload: count }));
      wsRef.current = socket;
    } catch (e) { console.warn('WebSocket init failed:', e); }
    return () => { if (socket) socket.disconnect(); };
  }, [state.sessionId, state.user, dispatch]);

  useEffect(() => {
    const h = (e) => {
      if (state.modal) return;
      const v = document.querySelector('video');
      if (!v) return;
      const actions = {
        'Space':     () => { e.preventDefault(); v.paused ? v.play() : v.pause(); },
        'ArrowLeft':  () => { e.preventDefault(); v.currentTime = Math.max(0, v.currentTime - 5); },
        'ArrowRight': () => { e.preventDefault(); v.currentTime = Math.min(v.duration||0, v.currentTime + 5); },
        'ArrowUp':    () => { e.preventDefault(); v.volume = Math.min(1, v.volume + 0.05); },
        'ArrowDown':  () => { e.preventDefault(); v.volume = Math.max(0, v.volume - 0.05); },
        'KeyF':       () => { e.preventDefault(); document.fullscreenElement ? document.exitFullscreen() : v.parentElement.requestFullscreen(); },
        'KeyM':       () => { e.preventDefault(); v.muted = !v.muted; },
        'KeyL':       () => { e.preventDefault(); v.loop = !v.loop; dispatch({ type: 'SET_LOOP', payload: v.loop }); },
        'Comma':      () => { e.preventDefault(); v.currentTime = Math.max(0, v.currentTime - 0.04); },
        'Period':     () => { e.preventDefault(); v.currentTime = Math.min(v.duration||0, v.currentTime + 0.04); },
      };
      if (actions[e.code]) actions[e.code]();
      else if (e.code.startsWith('Digit') && e.code.length === 6) v.currentTime = (v.duration||0) * (parseInt(e.code[5]) / 10);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [state.modal, dispatch]);

  const tabs = {
    'tab-notes': <NotesTab />,
    'tab-filters': <FiltersTab />,
    'tab-audio': <AudioTab />,
    'tab-looper': <LooperTab />,
    'tab-youtube': <YouTubeTab />,
  };

  return (
    <div className="flex flex-col h-screen bg-gradient-to-b from-slate-950 via-slate-950 to-slate-900 text-slate-100 overflow-hidden">
      <Header />
      <div className="flex flex-1 min-h-0">
        <div className="w-80 flex-shrink-0 border-r border-white/5 bg-slate-950/90 backdrop-blur-xl flex flex-col min-h-0 overflow-hidden">
          <Playlist />
        </div>
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 relative flex items-center justify-center bg-black/95 min-h-0">
            <VideoPlayer />
          </div>
          <div className="border-t border-white/5 bg-gradient-to-t from-slate-950/95 to-slate-950/80 backdrop-blur-lg">
            <TabControls />
            <div className="p-4 max-h-60 overflow-y-auto scroll-smooth transition-all duration-200">
              {tabs[state.activeTab] || <NotesTab />}
            </div>
          </div>
        </div>
      </div>
      {state.modal === 'auth' && <AuthModal />}
      {state.modal === 'profile' && <ProfileModal />}
      {state.modal === 'bookmarks' && <BookmarksModal />}
      {state.modal === 'playlists' && <PlaylistsModal />}
      {state.modal === 'share' && <ShareModal />}
      {state.modal === 'tags' && <TagsModal />}
      {state.modal === 'recent' && <RecentVideosModal />}
      {state.modal === 'shortcuts' && <KeyboardShortcutsModal />}
      <Toast />
    </div>
  );
}
