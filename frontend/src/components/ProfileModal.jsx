import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { API } from '../api';
import { formatTime } from '../utils';

export default function ProfileModal() {
  const { state, dispatch, showToast } = useApp();
  const { user } = state;
  const [profile, setProfile] = useState(null);
  const [logs, setLogs] = useState('');
  const [showLogs, setShowLogs] = useState(false);
  const [loading, setLoading] = useState(false);

  if (state.modal !== 'profile') return null;
  if (!user) return null;

  const handleClose = () => dispatch({ type: 'SET_MODAL', payload: null });

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    try {
      const data = await API.get('/api/auth/profile');
      setProfile(data);
    } catch {
      setProfile({ user, stats: {}, recentBookmarks: [], recentNotes: [] });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchProfile(); }, [fetchProfile]);

  const stats = profile?.stats || {};
  const recentBookmarks = profile?.recentBookmarks || [];
  const recentNotes = profile?.recentNotes || [];

  const statCards = [
    { label: 'Bookmarks', value: stats.bookmarkCount ?? stats.bookmarks ?? 0, icon: 'fa-bookmark', color: 'text-blue-400' },
    { label: 'Playlists', value: stats.playlistCount ?? stats.playlists ?? 0, icon: 'fa-list', color: 'text-purple-400' },
    { label: 'Notes', value: stats.noteCount ?? stats.notes ?? 0, icon: 'fa-note-sticky', color: 'text-green-400' },
    { label: 'Tags', value: stats.tagCount ?? stats.tags ?? 0, icon: 'fa-tags', color: 'text-yellow-400' },
    { label: 'Downloads', value: stats.downloadCount ?? stats.downloads ?? 0, icon: 'fa-download', color: 'text-pink-400' },
    { label: 'Views', value: stats.viewCount ?? stats.views ?? 0, icon: 'fa-eye', color: 'text-cyan-400' },
    { label: 'Snapshots', value: stats.snapshotCount ?? stats.snapshots ?? 0, icon: 'fa-camera', color: 'text-orange-400' },
    { label: 'Shares', value: stats.shareCount ?? stats.shares ?? 0, icon: 'fa-share-nodes', color: 'text-indigo-400' },
  ];

  const handleClearData = async () => {
    if (!window.confirm('Are you sure you want to clear all data? This action cannot be undone.')) return;
    try {
      await API.delete('/api/admin/data');
      showToast('All data cleared', 'success');
    } catch (err) {
      showToast('Failed to clear data: ' + err.message, 'error');
    }
  };

  const handleExport = async () => {
    try {
      const data = await API.get('/api/admin/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'vividplayer_export.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Data exported', 'success');
    } catch (err) {
      showToast('Export failed: ' + err.message, 'error');
    }
  };

  const handleViewLogs = async () => {
    try {
      const data = await API.get('/api/admin/logs');
      setLogs(typeof data === 'string' ? data : JSON.stringify(data, null, 2));
      setShowLogs(true);
    } catch (err) {
      showToast('Failed to load logs: ' + err.message, 'error');
    }
  };

  const avatarLetter = (user.username || user.email || 'U')[0].toUpperCase();

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60" onClick={handleClose}>
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl mx-4 p-6 shadow-2xl max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-5 flex-shrink-0">
          <h2 className="text-lg font-bold text-slate-100"><i className="fa-solid fa-user-pen text-blue-400 mr-2"></i>Profile</h2>
          <button onClick={handleClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-all"><i className="fa-solid fa-xmark"></i></button>
        </div>

        {loading ? (
          <div className="text-center text-slate-500 text-sm py-8"><i className="fa-solid fa-spinner fa-spin mr-2"></i>Loading...</div>
        ) : (
          <>
            <div className="flex items-center gap-4 mb-6 p-4 bg-slate-800/30 border border-slate-700/50 rounded-xl">
              <div className="w-14 h-14 rounded-full bg-blue-600 flex items-center justify-center text-xl font-bold text-white flex-shrink-0">{avatarLetter}</div>
              <div className="flex-1 min-w-0">
                <div className="text-lg font-semibold text-slate-100 truncate">{user.username || user.email || 'User'}</div>
                {user.email && <div className="text-sm text-slate-400 truncate">{user.email}</div>}
              </div>
              {user.role && (
                <span className={`flex-shrink-0 px-3 py-1 rounded-full text-xs font-medium ${user.role === 'admin' ? 'bg-red-900/40 text-red-400 border border-red-500/30' : 'bg-blue-900/40 text-blue-400 border border-blue-500/30'}`}>
                  {user.role}
                </span>
              )}
            </div>

            <div className="grid grid-cols-4 gap-2 mb-6">
              {statCards.map((s, idx) => (
                <div key={idx} className="bg-slate-800/40 border border-slate-700/40 rounded-lg p-3 text-center">
                  <i className={`fa-solid ${s.icon} ${s.color} text-lg mb-1`}></i>
                  <div className="text-lg font-bold text-slate-100">{s.value}</div>
                  <div className="text-[10px] text-slate-500 uppercase tracking-wider">{s.label}</div>
                </div>
              ))}
            </div>

            {recentBookmarks.length > 0 && (
              <div className="mb-4">
                <h3 className="text-sm font-medium text-slate-300 mb-2"><i className="fa-solid fa-bookmark text-blue-400 mr-1.5"></i>Recent Bookmarks</h3>
                <div className="space-y-1">
                  {recentBookmarks.slice(0, 5).map((b, idx) => (
                    <div key={b.id || b._id || idx} className="text-xs text-slate-400 bg-slate-800/30 rounded-lg px-3 py-2 truncate">{b.videoName || b.label || 'Bookmark'}{b.position != null ? ` @ ${formatTime(b.position)}` : ''}</div>
                  ))}
                </div>
              </div>
            )}

            {recentNotes.length > 0 && (
              <div className="mb-4">
                <h3 className="text-sm font-medium text-slate-300 mb-2"><i className="fa-solid fa-note-sticky text-green-400 mr-1.5"></i>Recent Notes</h3>
                <div className="space-y-1">
                  {recentNotes.slice(0, 5).map((n, idx) => (
                    <div key={n.id || n._id || idx} className="text-xs text-slate-400 bg-slate-800/30 rounded-lg px-3 py-2 truncate">{(n.content || '').substring(0, 80)}{n.content?.length > 80 ? '...' : ''}</div>
                  ))}
                </div>
              </div>
            )}

            {user.role === 'admin' && (
              <div className="border border-red-500/30 rounded-xl p-4 bg-red-900/10 mt-4">
                <h3 className="text-sm font-bold text-red-400 mb-3"><i className="fa-solid fa-shield-halved mr-2"></i>Admin Panel</h3>
                <div className="flex flex-wrap gap-3">
                  <button onClick={handleClearData} className="px-4 py-2 bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-500/30 rounded-lg text-sm font-medium transition-all"><i className="fa-solid fa-trash-can mr-1.5"></i>Clear All Data</button>
                  <button onClick={handleExport} className="px-4 py-2 bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 border border-blue-500/30 rounded-lg text-sm font-medium transition-all"><i className="fa-solid fa-file-export mr-1.5"></i>Export All Data</button>
                  <button onClick={handleViewLogs} className="px-4 py-2 bg-slate-700/50 hover:bg-slate-700/80 text-slate-300 border border-slate-600/50 rounded-lg text-sm font-medium transition-all"><i className="fa-solid fa-list mr-1.5"></i>View Action Logs</button>
                </div>
                {showLogs && (
                  <div className="mt-3">
                    <textarea readOnly value={logs} rows={8} className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-xs font-mono text-slate-400 focus:outline-none resize-none" />
                    <button onClick={() => setShowLogs(false)} className="mt-1 text-xs text-slate-500 hover:text-slate-300 transition-all">Hide logs</button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
