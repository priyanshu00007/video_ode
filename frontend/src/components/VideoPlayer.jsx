import React, { useRef, useEffect, useCallback, useState } from 'react';
import { useApp } from '../context/AppContext';
import { formatTime } from '../utils';

export default function VideoPlayer() {
  const { state, dispatch } = useApp();
  const { videoList, currentVideoIndex, volume, playbackRate, loop, muted, filters, eqGains, pointA, pointB, abEnabled, currentTime, duration, isPlaying } = state;
  const vr = useRef(null);
  const ac = useRef(null);
  const src = useRef(null);
  const gn = useRef(null);
  const eq = useRef([]);
  const cr = useRef(null);
  const [st, setSt] = useState({ show: false, time: 0, left: 0 });
  const [vd, setVd] = useState(volume || 1);
  const [spd, setSpd] = useState(playbackRate || 1);
  const [showControls, setShowControls] = useState(true);
  const ctrlTimer = useRef(null);

  const item = videoList?.[currentVideoIndex];
  const filterStr = filters ? `brightness(${filters.brightness??100}%) contrast(${filters.contrast??100}%) saturate(${filters.saturation??100}%) blur(${filters.blur??0}px) grayscale(${filters.grayscale??0}%) sepia(${filters.sepia??0}%)` : 'none';

  const initAudio = useCallback(() => {
    const v = vr.current;
    if (!v || ac.current) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      ac.current = ctx;
      const s = ctx.createMediaElementSource(v);
      src.current = s;
      const g = ctx.createGain();
      gn.current = g;
      const l = ctx.createBiquadFilter(); l.type = 'lowshelf'; l.frequency.value = 60;
      const m = ctx.createBiquadFilter(); m.type = 'peaking'; m.frequency.value = 1000; m.Q.value = 1;
      const h = ctx.createBiquadFilter(); h.type = 'highshelf'; h.frequency.value = 10000;
      eq.current = [l, m, h];
      s.connect(l); l.connect(m); m.connect(h); h.connect(g); g.connect(ctx.destination);
    } catch (e) { console.warn('Audio pipeline init failed:', e); }
  }, []);

  const adjustAudio = useCallback((val) => {
    const v = vr.current;
    if (!v) return;
    if (val <= 1) { v.volume = val; if (gn.current) gn.current.gain.value = 1; }
    else { v.volume = 1; if (gn.current) gn.current.gain.value = val; }
  }, []);

  useEffect(() => {
    if (eq.current.length === 3 && eqGains) {
      if (eq.current[0]) eq.current[0].gain.value = eqGains.low || 0;
      if (eq.current[1]) eq.current[1].gain.value = eqGains.mid || 0;
      if (eq.current[2]) eq.current[2].gain.value = eqGains.high || 0;
    }
  }, [eqGains]);

  useEffect(() => {
    if (item?.isYoutube) vr.current.src = '/api/youtube/play?url=' + encodeURIComponent(item.url);
    else if (item?.url) vr.current.src = item.url;
  }, [item]);

  useEffect(() => { if (vr.current) vr.current.volume = Math.min(1, volume); setVd(volume); }, [volume]);
  useEffect(() => { if (vr.current) vr.current.playbackRate = playbackRate; setSpd(playbackRate); }, [playbackRate]);
  useEffect(() => { if (vr.current) vr.current.loop = loop; }, [loop]);

  const showCtrl = useCallback(() => { setShowControls(true); if (ctrlTimer.current) clearTimeout(ctrlTimer.current); if (isPlaying) ctrlTimer.current = setTimeout(() => setShowControls(false), 3000); }, [isPlaying]);

  return (
    <div ref={cr} className="relative w-full h-full group" onMouseMove={showCtrl} onMouseLeave={() => isPlaying && setShowControls(false)}>
      <video ref={vr} className="w-full h-full object-contain" style={{ filter: filterStr }} onClick={() => { const v = vr.current; v.paused ? v.play() : v.pause(); }} playsInline crossOrigin="anonymous"
        onTimeUpdate={() => {
          const v = vr.current; if (!v || isNaN(v.duration)) return;
          dispatch({ type: 'SET_CURRENT_TIME', payload: v.currentTime });
          dispatch({ type: 'SET_DURATION', payload: v.duration });
          if (abEnabled && pointA !== null && pointB !== null && v.currentTime >= pointB) v.currentTime = pointA;
        }}
        onLoadedMetadata={() => { dispatch({ type: 'SET_DURATION', payload: vr.current?.duration || 0 }); initAudio(); }}
        onPlay={() => dispatch({ type: 'SET_PLAYING', payload: true })}
        onPause={() => { dispatch({ type: 'SET_PLAYING', payload: false }); setShowControls(true); }}
        onVolumeChange={() => { const v = vr.current; if (v) { dispatch({ type: 'SET_VOLUME', payload: v.volume }); dispatch({ type: 'SET_MUTED', payload: v.muted }); }}}
      />

      {/* Center play button */}
      {!isPlaying && (
        <div className="absolute inset-0 flex items-center justify-center cursor-pointer" onClick={() => vr.current?.play()}>
          <div className="w-16 h-16 rounded-full bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-white hover:bg-white/20 transition-all hover:scale-110 animate-scaleIn">
            <i className="fa-solid fa-play text-2xl ml-1"></i>
          </div>
        </div>
      )}

      {/* Bottom controls */}
      <div className={`absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/95 via-black/60 to-transparent pt-14 pb-4 px-5 transition-opacity duration-300 ${showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        {/* Seek */}
        <div className="flex items-center gap-3 mb-3">
          <span className="text-xs font-mono text-white/60 w-12 text-right">{formatTime(currentTime)}</span>
          <div className="flex-1 relative group/seek">
            <input type="range" min="0" max="1000" value={duration ? (currentTime/duration)*1000 : 0}
              onChange={e => { const v = vr.current; if (v) v.currentTime = (parseFloat(e.target.value)/1000) * (v.duration||0); }}
              onMouseMove={e => { const r = e.target.getBoundingClientRect(); const p = (e.clientX - r.left)/r.width; setSt({ show: true, time: p * (vr.current?.duration||0), left: e.clientX - r.left }); }}
              onMouseLeave={() => setSt({ show: false, time: 0, left: 0 })}
              className="w-full h-1 appearance-none bg-white/20 rounded-full cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-gradient-to-r [&::-webkit-slider-thumb]:from-blue-400 [&::-webkit-slider-thumb]:to-cyan-400 [&::-webkit-slider-thumb]:shadow-lg [&::-webkit-slider-thumb]:shadow-blue-500/30 [&::-webkit-slider-thumb]:transition-transform [&::-webkit-slider-thumb]:hover:scale-125"
            />
            {st.show && <div className="absolute -top-8 left-0 text-xs bg-black/80 px-2 py-1 rounded" style={{ left: Math.min(st.left, 95) + '%', transform: 'translateX(-50%)' }}>{formatTime(st.time)}</div>}
          </div>
          <span className="text-xs font-mono text-white/60 w-12">{formatTime(duration)}</span>
        </div>

        {/* Buttons */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            <button onClick={() => { const v = vr.current; if(v) v.currentTime = Math.max(0, v.currentTime-10); }} className="p-2 rounded-xl hover:bg-white/10 text-white/60 hover:text-white transition-all" title="Rewind 10s"><i className="fa-solid fa-backward-step text-sm"></i></button>
            <button onClick={() => { const v = vr.current; v?.paused ? v.play() : v?.pause(); }} className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all mx-1" title="Play/Pause">
              <i className={`fa-solid ${isPlaying ? 'fa-pause' : 'fa-play'} text-sm ${isPlaying ? '' : 'ml-0.5'}`}></i>
            </button>
            <button onClick={() => { const v = vr.current; if(v) v.currentTime = Math.min(v.duration||0, v.currentTime+10); }} className="p-2 rounded-xl hover:bg-white/10 text-white/60 hover:text-white transition-all" title="Forward 10s"><i className="fa-solid fa-forward-step text-sm"></i></button>
            <button onClick={() => { const v = vr.current; if(v) v.currentTime = Math.max(0, v.currentTime-0.04); }} className="p-2 rounded-xl hover:bg-white/10 text-white/60 hover:text-white transition-all" title="Frame back"><i className="fa-solid fa-backward text-xs"></i></button>
            <button onClick={() => { const v = vr.current; if(v) v.currentTime = Math.min(v.duration||0, v.currentTime+0.04); }} className="p-2 rounded-xl hover:bg-white/10 text-white/60 hover:text-white transition-all" title="Frame forward"><i className="fa-solid fa-forward text-xs"></i></button>
          </div>

          <div className="flex items-center gap-1">
            <button onClick={() => { const v = vr.current; if(v) v.muted = !v.muted; }} className="p-2 rounded-xl hover:bg-white/10 text-white/60 hover:text-white transition-all" title={muted ? 'Unmute' : 'Mute'}>
              <i className={`fa-solid ${muted || volume === 0 ? 'fa-volume-xmark' : volume < 0.5 ? 'fa-volume-low' : 'fa-volume-high'} text-sm`}></i>
            </button>
            <input type="range" min="0" max="200" value={Math.round((vd||1)*100)} onChange={e => { const val = parseFloat(e.target.value)/100; setVd(val); adjustAudio(val); dispatch({ type: 'SET_VOLUME', payload: val }); }}
              className="w-20 h-1 appearance-none bg-white/20 rounded-full [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-gradient-to-r [&::-webkit-slider-thumb]:from-blue-400 [&::-webkit-slider-thumb]:to-cyan-400" title="Volume"
            />
          </div>

          <div className="flex items-center gap-1">
            <span className="text-xs text-white/50 font-mono w-12 text-center">{spd.toFixed(2)}x</span>
            <button onClick={() => { const s = Math.min(4, (vr.current?.playbackRate||1)+0.25); dispatch({ type: 'SET_PLAYBACK_RATE', payload: s }); }} className="p-2 rounded-xl hover:bg-white/10 text-white/60 hover:text-white transition-all" title="Speed up"><i className="fa-solid fa-plus text-xs"></i></button>
            <button onClick={() => { const s = Math.max(0.25, (vr.current?.playbackRate||1)-0.25); dispatch({ type: 'SET_PLAYBACK_RATE', payload: s }); }} className="p-2 rounded-xl hover:bg-white/10 text-white/60 hover:text-white transition-all" title="Slow down"><i className="fa-solid fa-minus text-xs"></i></button>
            <button onClick={() => dispatch({ type: 'SET_LOOP', payload: !loop })} className={`p-2 rounded-xl transition-all ${loop ? 'bg-blue-500/20 text-blue-400' : 'hover:bg-white/10 text-white/60 hover:text-white'}`} title="Loop"><i className="fa-solid fa-arrows-rotate text-sm"></i></button>
            <button onClick={() => { try { vr.current?.requestPictureInPicture(); } catch(e) {} }} className="p-2 rounded-xl hover:bg-white/10 text-white/60 hover:text-white transition-all" title="Picture in Picture"><i className="fa-solid fa-image text-sm"></i></button>
            <button onClick={() => { const c = document.createElement('canvas'); c.width=vr.current?.videoWidth; c.height=vr.current?.videoHeight; c.getContext('2d')?.drawImage(vr.current,0,0); c.toBlob(b => { if(b){ const a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download='snapshot.png'; a.click(); }}); }} className="p-2 rounded-xl hover:bg-white/10 text-white/60 hover:text-white transition-all" title="Snapshot"><i className="fa-solid fa-camera text-sm"></i></button>
            <button onClick={() => { const el = cr.current; if (!document.fullscreenElement) el?.requestFullscreen(); else document.exitFullscreen(); }} className="p-2 rounded-xl hover:bg-white/10 text-white/60 hover:text-white transition-all" title="Fullscreen"><i className="fa-solid fa-expand text-sm"></i></button>
          </div>
        </div>
      </div>
    </div>
  );
}
