import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { API } from '../api';
import { formatTime, escapeHtml, normalizeYoutubeUrl } from '../utils';

const API_BASE = '';
const formats = [
  { id: 'mp4', label: 'MP4', icon: 'fa-solid fa-video', desc: 'Video' },
  { id: 'webm', label: 'WebM', icon: 'fa-solid fa-film', desc: 'Video' },
  { id: 'mp3', label: 'MP3', icon: 'fa-solid fa-music', desc: 'Audio' },
  { id: 'm4a', label: 'M4A', icon: 'fa-solid fa-headphones', desc: 'Audio' },
];

export default function YouTubeTab() {
  const { showToast } = useApp();
  const [url, setUrl] = useState('');
  const [fmt, setFmt] = useState('mp4');
  const [info, setInfo] = useState(null);
  const [dlState, setDlState] = useState('idle'); // idle|info|downloading|complete|failed
  const [dlProgress, setDlProgress] = useState({ percent: 0, speed: '', eta: '', remaining: '', filesize: '' });
  const [dlId, setDlId] = useState(null);
  const [dlTitle, setDlTitle] = useState('');
  const [dlFileName, setDlFileName] = useState('');
  const [recent, setRecent] = useState([]);
  const pollRef = useRef(null);

  const fetchInfo = useCallback(async () => {
    const u = normalizeYoutubeUrl(url.trim());
    if (!u) return;
    try {
      const d = await API.post('/api/youtube/info', { url: u });
      setInfo(d);
      setDlState('info');
    } catch { showToast('Failed to fetch video info', 'error'); }
  }, [url, showToast]);

  const startDl = useCallback(async () => {
    const u = normalizeYoutubeUrl(url.trim());
    if (!u) return;
    try {
      const d = await API.post('/api/youtube/download', { url: u, format: fmt });
      setDlId(d.downloadId);
      setDlTitle(d.title || '');
      setDlState('downloading');
      setDlProgress({ percent: 0, speed: '', eta: '', remaining: '', filesize: '' });
      showToast('Download started', 'info');
    } catch (e) { showToast('Download failed: ' + e.message, 'error'); setDlState('failed'); }
  }, [url, fmt, showToast]);

  useEffect(() => {
    if (dlState !== 'downloading' || !dlId) return;
    pollRef.current = setInterval(async () => {
      try {
        const s = await API.get('/api/youtube/download-status/' + dlId);
        setDlProgress({ percent: s.percent || 0, speed: s.speed || '', eta: s.eta || '', remaining: s.remaining || '', filesize: s.totalSize || '' });
        if (s.status === 'completed' || s.percent >= 100) {
          setDlState('complete');
          setDlFileName(`${dlId}.${fmt}`);
          clearInterval(pollRef.current);
          showToast('Download complete!', 'success');
        } else if (s.status === 'failed' || s.percent < 0) {
          setDlState('failed');
          clearInterval(pollRef.current);
          showToast('Download failed', 'error');
        }
      } catch {}
    }, 2000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [dlState, dlId, fmt, showToast]);

  useEffect(() => {
    (async () => { try { setRecent(await API.get('/api/youtube/history')); } catch {} })();
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, []);

  const pct = dlProgress.percent || 0;

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <input value={url} onChange={e => setUrl(e.target.value)} onKeyDown={e => e.key === 'Enter' && fetchInfo()}
          placeholder="Paste YouTube link..." className="flex-1 px-4 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder-white/20 focus:outline-none focus:border-blue-500/50 transition-all"
        />
        <button onClick={fetchInfo} className="px-4 py-2.5 bg-gradient-to-r from-red-600 to-red-500 hover:from-red-500 hover:to-red-400 text-white rounded-xl text-sm font-bold transition-all shadow-lg shadow-red-500/20">
          <i className="fa-brands fa-youtube mr-1.5"></i>Fetch
        </button>
      </div>

      {info && (
        <div className="flex gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/5">
          {info.thumbnail && <img src={info.thumbnail} alt="" className="w-24 h-16 rounded-lg object-cover flex-shrink-0" />}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-white/90 truncate">{info.title}</p>
            <p className="text-xs text-white/40 mt-0.5">{info.duration ? formatTime(info.duration) : ''} | {info.channel}</p>
          </div>
        </div>
      )}

      <div className="flex gap-2">
        {formats.map(f => (
          <button key={f.id} onClick={() => setFmt(f.id)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${fmt === f.id ? 'bg-blue-500/20 text-blue-400 border-blue-500/40' : 'bg-white/5 text-white/50 border-white/10 hover:bg-white/10'}`}>
            <i className={f.icon}></i> {f.label}
          </button>
        ))}
        <div className="flex-1"></div>
        {dlState === 'info' && (
          <button onClick={startDl} className="px-4 py-2 bg-gradient-to-r from-blue-600 to-cyan-500 text-white rounded-xl text-sm font-bold hover:shadow-lg hover:shadow-blue-500/20 transition-all">
            <i className="fa-solid fa-download mr-1.5"></i>Download
          </button>
        )}
      </div>

      {dlState === 'downloading' && (
        <div className="p-4 rounded-xl bg-white/[0.03] border border-blue-500/20">
          <div className="flex justify-between text-xs text-white/60 mb-2">
            <span><i className="fa-solid fa-spinner fa-spin mr-1.5"></i>{dlTitle?.substring(0, 40)}</span>
            <span className="font-bold text-blue-400">{Math.round(pct)}%</span>
          </div>
          <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 rounded-full transition-all duration-500" style={{ width: pct + '%' }}></div>
          </div>
          <div className="flex gap-4 mt-2 text-[10px] text-white/40 font-mono">
            {dlProgress.speed && <span>Speed: {dlProgress.speed}</span>}
            {dlProgress.eta && <span>ETA: {dlProgress.eta}</span>}
            {dlProgress.remaining && <span>{typeof dlProgress.remaining === 'number' ? dlProgress.remaining.toFixed(1) + ' MB left' : dlProgress.remaining}</span>}
          </div>
        </div>
      )}

      {dlState === 'complete' && (
        <div className="p-4 rounded-xl bg-green-500/10 border border-green-500/20 text-center">
          <i className="fa-solid fa-check-circle text-green-400 text-2xl mb-2"></i>
          <p className="text-sm font-bold text-green-400 mb-2">Download Complete!</p>
          <a href={API_BASE + '/api/youtube/file/' + dlFileName} download className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-green-600 to-emerald-500 text-white rounded-xl text-sm font-bold hover:shadow-lg hover:shadow-green-500/20 transition-all">
            <i className="fa-solid fa-floppy-disk"></i> Save File
          </a>
        </div>
      )}

      {dlState === 'failed' && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-center">
          <i className="fa-solid fa-circle-exclamation text-red-400 text-2xl mb-2"></i>
          <p className="text-sm text-red-400">Download failed</p>
        </div>
      )}

      {recent.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-bold text-white/50 uppercase tracking-wider"><i className="fa-solid fa-clock-rotate-left mr-1.5"></i>Recent Downloads</h4>
            <button onClick={() => { (async () => { try { setRecent(await API.get('/api/youtube/history')); } catch {} })(); }} className="text-[10px] text-blue-400 hover:text-blue-300 transition">
              <i className="fa-solid fa-rotate"></i>
            </button>
          </div>
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {recent.slice(0, 10).map((r, i) => (
              <div key={i} className="flex items-center gap-3 p-2 rounded-lg bg-white/[0.02] hover:bg-white/5 transition text-xs text-white/50">
                <i className={`fa-solid ${r.status === 'completed' ? 'fa-check-circle text-green-400' : r.status === 'failed' ? 'fa-circle-xmark text-red-400' : 'fa-spinner fa-spin text-blue-400'}`}></i>
                <span className="flex-1 truncate">{r.title || r.url}</span>
                {r.file_size && <span className="text-[10px] text-white/30">{(r.file_size/1048576).toFixed(1)} MB</span>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
