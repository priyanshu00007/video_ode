import React, { createContext, useContext, useReducer, useCallback, useRef, useEffect } from 'react';

const AppContext = createContext();

const STORAGE_KEY = 'vividplayer_state';

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

const saved = loadState();

const initialState = {
  videoList: (saved?.videoList || []).filter(v => v.url && !v.url.startsWith('blob:')),
  currentVideoIndex: saved?.currentVideoIndex != null ? Math.min(saved.currentVideoIndex, saved?.videoList?.length - 1 || 0) : -1,
  volume: saved?.volume ?? 1,
  playbackRate: saved?.playbackRate ?? 1,
  loop: saved?.loop ?? false,
  muted: false,
  user: null,
  token: localStorage.getItem('vivid_jwt') || null,
  activeTab: 'notes',
  modal: null,
  toasts: [],
  onlineCount: 0,
  sessionId: null,
  currentVideoId: null,
  filters: saved?.filters || { brightness: 100, contrast: 100, saturation: 100, blur: 0, grayscale: 0, sepia: 0 },
  eqGains: saved?.eqGains || { low: 0, mid: 0, high: 0 },
  pointA: null,
  pointB: null,
  abEnabled: false,
  pip: false,
  isFullscreen: false,
  currentTime: 0,
  duration: 0,
  isPlaying: false,
  uploadProgress: null,
  ytDownloadProgress: null,
  ytDownloadComplete: null,
  ytDownloadFailed: null,
};

function reducer(state, action) {
  switch (action.type) {
    case 'SET_VIDEO_LIST':
      return { ...state, videoList: action.payload };
    case 'SET_CURRENT_INDEX':
      return { ...state, currentVideoIndex: action.payload };
    case 'SET_VOLUME':
      return { ...state, volume: action.payload };
    case 'SET_PLAYBACK_RATE':
      return { ...state, playbackRate: action.payload };
    case 'SET_LOOP':
      return { ...state, loop: action.payload };
    case 'SET_MUTED':
      return { ...state, muted: action.payload };
    case 'SET_USER':
      return { ...state, user: action.payload.user, token: action.payload.token };
    case 'LOGOUT':
      return { ...state, user: null, token: null };
    case 'SET_ACTIVE_TAB':
      return { ...state, activeTab: action.payload };
    case 'SET_MODAL':
      return { ...state, modal: action.payload };
    case 'ADD_TOAST':
      return { ...state, toasts: [...state.toasts, { id: Date.now(), ...action.payload }] };
    case 'REMOVE_TOAST':
      return { ...state, toasts: state.toasts.filter(t => t.id !== action.payload) };
    case 'SET_ONLINE_COUNT':
      return { ...state, onlineCount: action.payload };
    case 'SET_SESSION':
      return { ...state, sessionId: action.payload };
    case 'SET_CURRENT_VIDEO_ID':
      return { ...state, currentVideoId: action.payload };
    case 'SET_FILTERS':
      return { ...state, filters: { ...state.filters, ...action.payload } };
    case 'SET_EQ':
      return { ...state, eqGains: { ...state.eqGains, ...action.payload } };
    case 'SET_POINT_A':
      return { ...state, pointA: action.payload };
    case 'SET_POINT_B':
      return { ...state, pointB: action.payload };
    case 'SET_AB_ENABLED':
      return { ...state, abEnabled: action.payload };
    case 'SET_PIP':
      return { ...state, pip: action.payload };
    case 'SET_FULLSCREEN':
      return { ...state, isFullscreen: action.payload };
    case 'SET_CURRENT_TIME':
      return { ...state, currentTime: action.payload };
    case 'SET_DURATION':
      return { ...state, duration: action.payload };
    case 'SET_PLAYING':
      return { ...state, isPlaying: action.payload };
    case 'SET_UPLOAD_PROGRESS':
      return { ...state, uploadProgress: action.payload };
    case 'SET_YT_PROGRESS':
      return { ...state, ytDownloadProgress: action.payload };
    case 'SET_YT_COMPLETE':
      return { ...state, ytDownloadComplete: action.payload };
    case 'SET_YT_FAILED':
      return { ...state, ytDownloadFailed: action.payload };
    default:
      return state;
  }
}

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const saveTimer = useRef(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Debounced save to localStorage
  const debouncedSave = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      const s = stateRef.current;
      const data = {
        videoList: s.videoList.map(v => ({
          name: v.name, url: v.url, isDemo: v.isDemo, isYoutube: v.isYoutube,
          isUrl: v.isUrl, serverUrl: v.serverUrl || null, progress: v.progress || 0, lastPosition: v.lastPosition || 0
        })),
        currentVideoIndex: s.currentVideoIndex,
        volume: s.volume,
        playbackRate: s.playbackRate,
        loop: s.loop,
        filters: s.filters,
        eqGains: s.eqGains,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    }, 2000);
  }, []);

  // Auto-save every 10 seconds as fallback
  useEffect(() => {
    const interval = setInterval(() => debouncedSave(), 10000);
    return () => clearInterval(interval);
  }, [debouncedSave]);

  // Save on visibility change
  useEffect(() => {
    const handler = () => {
      if (document.hidden) {
        if (saveTimer.current) clearTimeout(saveTimer.current);
        const s = stateRef.current;
        const data = {
          videoList: s.videoList.map(v => ({ name: v.name, url: v.url, isDemo: v.isDemo, isYoutube: v.isYoutube, isUrl: v.isUrl, serverUrl: v.serverUrl || null, progress: v.progress || 0, lastPosition: v.lastPosition || 0 })),
          currentVideoIndex: s.currentVideoIndex,
          volume: s.volume,
          playbackRate: s.playbackRate,
          loop: s.loop,
          filters: s.filters,
          eqGains: s.eqGains,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      }
    };
    document.addEventListener('visibilitychange', handler);
    return () => document.removeEventListener('visibilitychange', handler);
  }, []);

  const showToast = useCallback((message, type = 'info') => {
    dispatch({ type: 'ADD_TOAST', payload: { message, type } });
    setTimeout(() => dispatch({ type: 'REMOVE_TOAST', payload: Date.now() }), 3500);
  }, []);

  const addToVideoList = useCallback((item) => {
    dispatch(prev => {
      let list = [...prev.videoList];
      if (list.length >= 500) {
        const removed = list.shift();
        if (!removed.isDemo && removed.url && removed.url.startsWith('blob:')) URL.revokeObjectURL(removed.url);
      }
      list.push(item);
      return { ...prev, videoList: list, currentVideoIndex: list.length - 1 };
    });
  }, []);

  const removeFromVideoList = useCallback((idx) => {
    dispatch(prev => {
      let list = [...prev.videoList];
      if (!list[idx].isDemo && list[idx].url.startsWith('blob:')) URL.revokeObjectURL(list[idx].url);
      list.splice(idx, 1);
      let newIndex = prev.currentVideoIndex;
      if (list.length === 0) newIndex = -1;
      else if (idx === prev.currentVideoIndex) newIndex = Math.max(0, newIndex - 1);
      else if (idx < prev.currentVideoIndex) newIndex--;
      return { ...prev, videoList: list, currentVideoIndex: newIndex };
    });
  }, []);

  const selectVideo = useCallback((idx) => {
    dispatch({ type: 'SET_CURRENT_INDEX', payload: idx });
  }, []);

  const value = {
    state, dispatch, debouncedSave, showToast, addToVideoList, removeFromVideoList, selectVideo
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
