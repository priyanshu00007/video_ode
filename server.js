require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const mysql = require('mysql2/promise');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const http = require('http');
const { execFile, exec: execCb } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(execCb);

function runCommand(cmd, args, opts = {}) {
  const fullCmd = `"${cmd}" ${args.map(a => `"${a}"`).join(' ')}`;
  return execAsync(fullCmd, { timeout: opts.timeout || 120000, maxBuffer: 50 * 1024 * 1024, windowsHide: true });
}
const { initialize: initDB, DB_CONFIG, DB_NAME } = require('./database');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();

function sanitize(params) {
  return params.map(p => p === undefined ? null : p);
}
const server = http.createServer(app);
const PORT = process.env.SERVER_PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'vividplayer_fallback_secret';
const JWT_EXPIRES = process.env.JWT_EXPIRES_IN || '7d';

let db;
let io;

// Handle EADDRINUSE: kill old process and retry
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[SERVER] Port ${PORT} in use, killing old process and retrying...`);
    require('child_process').exec(`netstat -ano | findstr :${PORT}`, (e, stdout) => {
      const lines = stdout.trim().split('\n');
      for (const line of lines) {
        const parts = line.trim().split(/\s+/);
        const pid = parseInt(parts[parts.length - 1]);
        if (pid && pid !== process.pid) {
          try { process.kill(pid, 'SIGTERM'); } catch {}
        }
      }
      setTimeout(() => { server.close(); server.listen(PORT); }, 2000);
    });
  }
});

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(morgan('combined'));
// Serve React build if it exists
const frontendDist = path.join(__dirname, 'frontend', 'dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
}
app.use(express.static(path.join(__dirname)));

// Ensure directories
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const DOWNLOAD_DIR = path.join(__dirname, 'downloads');
const downloadProgress = {};
const THUMB_DIR = path.join(__dirname, 'thumbnails');
[UPLOAD_DIR, DOWNLOAD_DIR, THUMB_DIR].forEach(d => {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
});

// Multer
const multer = require('multer');
const upload = multer({ dest: UPLOAD_DIR, limits: { fileSize: 2 * 1024 * 1024 * 1024 } });

// ==================== JWT AUTH MIDDLEWARE ====================

function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) { req.user = null; return next(); }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch { req.user = null; next(); }
}

function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  next();
}

// ==================== LOGGER ====================

function logAction(req, eventType, category, data = {}) {
  const sessionId = req.headers['x-session-id'] || null;
  const videoId = req.headers['x-video-id'] || null;
  db.execute(
    `INSERT INTO action_logs (session_id, video_id, event_type, event_category, event_data, ip_address, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [sessionId, videoId, eventType, category, JSON.stringify(data), req.ip, req.get('user-agent')]
  ).catch(err => console.error('[LOG] Failed:', err.message));
}

// ==================== AUTH ROUTES ====================

app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;
    if (!username || !email || !password) return res.status(400).json({ error: 'All fields required' });
    const [existing] = await db.execute('SELECT id FROM users WHERE email = ? OR username = ?', [email, username]);
    if (existing.length > 0) return res.status(409).json({ error: 'User already exists' });
    const id = uuidv4();
    const hash = await bcrypt.hash(password, 10);
    await db.execute('INSERT INTO users (id, username, email, password_hash) VALUES (?, ?, ?, ?)', [id, username, email, hash]);
    const token = jwt.sign({ id, username, email, role: 'user' }, JWT_SECRET, { expiresIn: JWT_EXPIRES });
    logAction(req, 'user_registered', 'auth', { user_id: id, username });
    res.json({ success: true, token, user: { id, username, email, role: 'user' } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, email, password } = req.body;
    const identifier = email || username;
    if (!identifier || !password) return res.status(400).json({ error: 'Credentials required' });
    const [rows] = await db.execute('SELECT * FROM users WHERE email = ? OR username = ?', [identifier, identifier]);
    if (rows.length === 0) return res.status(401).json({ error: 'Invalid credentials' });
    const user = rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Invalid credentials' });
    const token = jwt.sign({ id: user.id, username: user.username, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: JWT_EXPIRES });
    logAction(req, 'user_logged_in', 'auth', { user_id: user.id });
    res.json({ success: true, token, user: { id: user.id, username: user.username, email: user.email, role: user.role } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/auth/me', authMiddleware, requireAuth, async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT id, username, email, role, avatar_url, created_at FROM users WHERE id = ?', [req.user.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'User not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/auth/profile', authMiddleware, requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const [[user]] = await db.execute('SELECT id, username, email, role, avatar_url, created_at FROM users WHERE id = ?', [userId]);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const [[bmCount]] = await db.execute('SELECT COUNT(*) as c FROM bookmarks WHERE user_id = ?', [userId]);
    const [[plCount]] = await db.execute('SELECT COUNT(*) as c FROM playlists WHERE user_id = ?', [userId]);
    const [[tagCount]] = await db.execute('SELECT COUNT(*) as c FROM tags WHERE user_id = ?', [userId]);
    const [[noteCount]] = await db.execute('SELECT COUNT(*) as c FROM notes', []);
    const [[dlCount]] = await db.execute('SELECT COUNT(*) as c FROM youtube_downloads', []);
    const [[viewCount]] = await db.execute('SELECT COUNT(*) as c FROM video_views', []);
    const [[snapCount]] = await db.execute('SELECT COUNT(*) as c FROM snapshots', []);
    const [[shareCount]] = await db.execute('SELECT COUNT(*) as c FROM share_links WHERE created_by = ?', [userId]);

    const [recentBookmarks] = await db.execute(
      'SELECT id, video_name, label, position_seconds, duration_seconds, created_at FROM bookmarks WHERE user_id = ? ORDER BY created_at DESC LIMIT 5', [userId]
    );
    const [recentNotes] = await db.execute(
      'SELECT id, title, created_at FROM notes ORDER BY created_at DESC LIMIT 5'
    );

    res.json({
      user,
      stats: {
        bookmarks: bmCount.c,
        playlists: plCount.c,
        notes: noteCount.c,
        tags: tagCount.c,
        downloads: dlCount.c,
        views: viewCount.c,
        snapshots: snapCount.c,
        shares: shareCount.c
      },
      recentBookmarks,
      recentNotes
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== SESSION ROUTES ====================

app.post('/api/sessions', async (req, res) => {
  try {
    const id = uuidv4();
    const ip = req.ip;
    const ua = req.get('user-agent');
    await db.execute('INSERT INTO sessions (id, ip_address, user_agent) VALUES (?, ?, ?)', [id, ip, ua]);
    logAction(req, 'session_created', 'session', { session_id: id });
    res.json({ success: true, sessionId: id });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/sessions/:id', async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT * FROM sessions WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Session not found' });
    res.json(rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/api/sessions/:id/heartbeat', async (req, res) => {
  try {
    await db.execute('UPDATE sessions SET last_active = NOW() WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/api/sessions/:id/watch-summary', async (req, res) => {
  try {
    const { totalVideosWatched, totalWatchTime } = req.body;
    await db.execute('UPDATE sessions SET total_video_plays = ?, total_page_views = ? WHERE id = ?', [totalVideosWatched || 0, totalWatchTime || 0, req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== VIDEO ROUTES ====================

app.post('/api/videos', async (req, res) => {
  try {
    const { sessionId, name, url, isDemo, fileSize, duration, fileType, thumbnailUrl } = req.body;
    const id = uuidv4();
    await db.execute(
      `INSERT INTO videos (id, session_id, name, url, is_demo, file_size, duration_seconds, file_type, thumbnail_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, sessionId || null, name, url || null, isDemo ? 1 : 0, fileSize || 0, duration || 0, fileType || '', thumbnailUrl || null]
    );
    if (sessionId) await db.execute('UPDATE sessions SET total_video_plays = total_video_plays + 1 WHERE id = ?', [sessionId]);
    logAction(req, 'video_added', 'video', { video_id: id, name, isDemo });
    res.json({ success: true, videoId: id });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const ext = path.extname(req.file.originalname) || '';
    const newName = req.file.filename + ext;
    const newPath = path.join(req.file.destination, newName);
    await fs.promises.rename(req.file.path, newPath);
    const publicUrl = `/uploads/${newName}`;
    logAction(req, 'file_uploaded', 'upload', { originalName: req.file.originalname, storedName: newName });
    res.json({ success: true, url: publicUrl, name: req.file.originalname });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/videos', async (req, res) => {
  try {
    const { sessionId, search, tagId } = req.query;
    let query = `SELECT v.*, 
      (SELECT COUNT(*) FROM video_views WHERE video_id = v.id) as total_views,
      (SELECT COUNT(*) FROM notes WHERE video_id = v.id) as total_notes,
      (SELECT COUNT(*) FROM annotations WHERE video_id = v.id) as total_annotations,
      (SELECT COUNT(*) FROM snapshots WHERE video_id = v.id) as total_snapshots
      FROM videos v`;
    const params = [];
    const conditions = [];
    if (sessionId) { conditions.push('v.session_id = ?'); params.push(sessionId); }
    if (search) { conditions.push('(v.name LIKE ? OR v.url LIKE ?)'); params.push(`%${search}%`, `%${search}%`); }
    if (tagId) {
      conditions.push('v.id IN (SELECT video_id FROM video_tags WHERE tag_id = ?)');
      params.push(tagId);
    }
    if (conditions.length > 0) query += ' WHERE ' + conditions.join(' AND ');
    query += ' ORDER BY v.created_at DESC';
    const [rows] = await db.execute(query, params);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/videos/:id', async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT v.*, 
        (SELECT COUNT(*) FROM video_views WHERE video_id = v.id) as total_views,
        (SELECT COUNT(*) FROM notes WHERE video_id = v.id) as total_notes,
        (SELECT COUNT(*) FROM annotations WHERE video_id = v.id) as total_annotations
       FROM videos v WHERE v.id = ?`, [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Video not found' });
    res.json(rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/videos/:id', async (req, res) => {
  try {
    await db.execute('DELETE FROM videos WHERE id = ?', [req.params.id]);
    logAction(req, 'video_deleted', 'video', { video_id: req.params.id });
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== VIDEO STREAMING (Range Request Support) ====================

app.get('/api/stream/:filename', async (req, res) => {
  try {
    const filePath = path.join(UPLOAD_DIR, req.params.filename);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File not found' });
    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const ext = path.extname(filePath).toLowerCase();
    const mimeTypes = { '.mp4': 'video/mp4', '.webm': 'video/webm', '.ogg': 'video/ogg', '.mkv': 'video/x-matroska', '.avi': 'video/x-msvideo', '.mov': 'video/quicktime', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.flac': 'audio/flac', '.m4a': 'audio/mp4' };
    const contentType = mimeTypes[ext] || 'application/octet-stream';

    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : Math.min(start + 10 * 1024 * 1024 - 1, fileSize - 1);
      const chunkSize = end - start + 1;
      const stream = fs.createReadStream(filePath, { start, end });
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType
      });
      stream.pipe(res);
    } else {
      res.writeHead(200, { 'Content-Length': fileSize, 'Content-Type': contentType, 'Accept-Ranges': 'bytes' });
      fs.createReadStream(filePath).pipe(res);
    }
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== YOUTUBE DOWNLOAD ROUTES (yt-dlp) ====================

function normalizeYoutubeUrl(url) {
  // Normalize youtu.be short links
  const shortMatch = url.match(/youtu\.be\/([a-zA-Z0-9_-]+)/);
  if (shortMatch) return `https://www.youtube.com/watch?v=${shortMatch[1]}`;
  // Normalize embed links
  const embedMatch = url.match(/youtube\.com\/embed\/([a-zA-Z0-9_-]+)/);
  if (embedMatch) return `https://www.youtube.com/watch?v=${embedMatch[1]}`;
  // Already a watch URL or playlist URL — pass through
  return url;
}

async function ytdlpJson(url, extraArgs = []) {
  const normalizedUrl = normalizeYoutubeUrl(url);
  const args = ['-m', 'yt_dlp', '--dump-json', '--no-download', '--no-warnings', '--no-playlist', ...extraArgs, normalizedUrl];
  const { stdout } = await runCommand('python', args, { timeout: 60000 });
  return JSON.parse(stdout);
}

app.post('/api/youtube/info', async (req, res) => {
  try {
    const { url } = req.body;
    if (!url) return res.status(400).json({ error: 'URL required' });
    const info = await ytdlpJson(url);
    const formats = (info.formats || []).map(f => ({
      itag: f.format_id,
      quality: f.format_note || f.quality_label || f.height + 'p' || 'unknown',
      container: f.ext,
      codecs: f.acodec !== 'none' && f.vcodec !== 'none' ? `${f.vcodec}/${f.acodec}` : (f.vcodec !== 'none' ? f.vcodec : f.acodec),
      contentLength: f.filesize || f.filesize_approx || null,
      hasVideo: f.vcodec !== 'none',
      hasAudio: f.acodec !== 'none',
      bitrate: f.tbr || f.abr || 0,
      audioBitrate: f.abr || 0,
      fps: f.fps || 0,
      resolution: f.resolution || ''
    }));
    res.json({
      success: true,
      video: {
        title: info.title,
        lengthSeconds: info.duration,
        thumbnail: info.thumbnail || (info.thumbnails && info.thumbnails.length > 0 ? info.thumbnails[info.thumbnails.length - 1].url : null),
        author: info.uploader || info.channel || '',
        viewCount: info.view_count,
        shortDescription: info.description || ''
      },
      formats
    });
  } catch (err) {
    console.error('[YT] Info error:', err.message);
    res.status(500).json({ error: 'Failed to get video info: ' + (err.stderr || err.message).substring(0, 200) });
  }
});

app.post('/api/youtube/download', async (req, res) => {
  try {
    const { url, format } = req.body;
    if (!url) return res.status(400).json({ error: 'URL required' });

    const info = await ytdlpJson(url);
    const videoId = uuidv4();
    const title = (info.title || 'video').replace(/[^a-zA-Z0-9 ]/g, '').substring(0, 80);
    const thumbnail = info.thumbnail || (info.thumbnails && info.thumbnails.length > 0 ? info.thumbnails[info.thumbnails.length - 1].url : null);
    const totalSize = info.requested_formats ? info.requested_formats.reduce((s, f) => s + (f.filesize || f.filesize_approx || 0), 0) : (info.filesize || info.filesize_approx || 0);

    const sessionId = req.headers['x-session-id'] || null;
    await db.execute(
      `INSERT INTO youtube_downloads (id, session_id, video_url, video_title, video_thumbnail, format, quality, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'downloading')`,
      [videoId, sessionId, url, title, thumbnail, format || 'mp4', 'best']
    );

    let ext = 'mp4';
    let ytArgs = ['--newline'];
    if (format === 'mp3') {
      ytArgs = [...ytArgs, '-x', '--audio-format', 'mp3'];
      ext = 'mp3';
    } else if (format === 'webm') {
      ytArgs = [...ytArgs, '-f', 'bestvideo[ext=webm]+bestaudio[ext=webm]/best[ext=webm]/best'];
      ext = 'webm';
    } else {
      ytArgs = [...ytArgs, '-f', 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best'];
      ext = 'mp4';
    }

    const outFileName = `${videoId}.${ext}`;
    const outTemplate = path.join(DOWNLOAD_DIR, `${videoId}.%(ext)s`);

    ytArgs = [...ytArgs, '-o', outTemplate, '--no-warnings', normalizeYoutubeUrl(url)];

    // Store progress in memory for polling
    downloadProgress[videoId] = { percent: 0, speed: '', eta: '', totalSize: totalSize || 0, totalBytes: totalSize || 0, downloadedSize: 0 };

    const fullCmd = `python ${['-m', 'yt_dlp', ...ytArgs].map(a => `"${a}"`).join(' ')}`;
    const child = require('child_process').exec(fullCmd, { timeout: 600000, maxBuffer: 50 * 1024 * 1024, windowsHide: true });

    child.stdout.on('data', async (line) => {
      const str = line.toString();
      // Parse: [download]  45.2% of  156.72MiB at  2.50MiB/s ETA 01:02
      const pctMatch = str.match(/(\d+\.?\d*)%/);
      const speedMatch = str.match(/at\s+([\d.]+\S+\/s)/);
      const etaMatch = str.match(/ETA\s+(\S+)/);
      const sizeMatch = str.match(/of\s+([\d.]+\S+)/);
      if (pctMatch && downloadProgress[videoId]) {
        downloadProgress[videoId].percent = Math.min(parseFloat(pctMatch[1]), 100);
        if (speedMatch) downloadProgress[videoId].speed = speedMatch[1];
        if (etaMatch) downloadProgress[videoId].eta = etaMatch[1];
        if (sizeMatch) downloadProgress[videoId].totalSize = sizeMatch[1];
      }
    });

    child.on('close', async (code) => {
      if (code !== 0) {
        if (downloadProgress[videoId]) downloadProgress[videoId].percent = -1;
        await db.execute('UPDATE youtube_downloads SET status = ?, error_message = ? WHERE id = ?', ['failed', 'Download failed with code ' + code, videoId]);
        delete downloadProgress[videoId];
        return;
      }
      const possibleFiles = fs.readdirSync(DOWNLOAD_DIR).filter(f => f.startsWith(videoId));
      const actualFile = possibleFiles.length > 0 ? possibleFiles[0] : outFileName;
      const actualPath = path.join(DOWNLOAD_DIR, actualFile);
      const fileSize = fs.existsSync(actualPath) ? fs.statSync(actualPath).size : 0;
      if (downloadProgress[videoId]) {
        downloadProgress[videoId].percent = 100;
        downloadProgress[videoId].status = 'completed';
      }
      await db.execute(
        `UPDATE youtube_downloads SET status = 'completed', file_path = ?, file_size = ?, completed_at = NOW() WHERE id = ?`,
        [actualPath, fileSize, videoId]
      );
    });

    res.json({
      success: true,
      downloadId: videoId,
      title,
      format: ext,
      thumbnail,
      totalSize: totalSize || 0
    });
  } catch (err) {
    console.error('[YT] Download error:', err.message);
    res.status(500).json({ error: 'Download failed: ' + (err.stderr || err.message).substring(0, 200) });
  }
});

app.get('/api/youtube/file/:filename', (req, res) => {
  const filePath = path.join(DOWNLOAD_DIR, req.params.filename);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File not found' });
  const ext = path.extname(filePath).toLowerCase();
  const mimeTypes = { '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4' };
  const stat = fs.statSync(filePath);
  res.writeHead(200, {
    'Content-Disposition': `attachment; filename="${req.params.filename}"`,
    'Content-Length': stat.size,
    'Content-Type': mimeTypes[ext] || 'application/octet-stream'
  });
  fs.createReadStream(filePath).pipe(res);
});

// Get direct YouTube video URL for browser playback (redirect approach)
app.get('/api/youtube/play', async (req, res) => {
  const { url } = req.query;
  if (!url) return res.status(400).json({ error: 'URL required' });
  try {
    const normalizedUrl = normalizeYoutubeUrl(url);
    const { exec } = require('child_process');
    const cmd = `python -m yt_dlp -g -f "best[ext=mp4]" --no-warnings --no-playlist "${normalizedUrl.replace(/"/g, '\\"')}"`;
    exec(cmd, { timeout: 30000, windowsHide: true, maxBuffer: 1024 * 1024 }, (err, stdout) => {
      if (err) return res.status(500).json({ error: 'Failed to get stream URL' });
      const directUrl = stdout.trim();
      if (!directUrl) return res.status(500).json({ error: 'No stream URL found' });
      // Redirect browser to the direct YouTube CDN URL for native streaming
      res.redirect(directUrl);
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/youtube/download-status/:id', (req, res) => {
  const id = req.params.id;
  const progress = downloadProgress[id];
  if (progress) {
    return res.json({ id, ...progress });
  }
  // Check DB for completed/failed
  db.execute('SELECT id, status, file_path, file_size, error_message FROM youtube_downloads WHERE id = ?', [id])
    .then(([rows]) => {
      if (rows.length === 0) return res.status(404).json({ error: 'Not found' });
      const row = rows[0];
      res.json({ id: row.id, status: row.status, percent: row.status === 'completed' ? 100 : (row.status === 'failed' ? -1 : 0), fileSize: row.file_size || 0, filePath: row.file_path || '', error: row.error_message || '' });
    })
    .catch(err => res.status(500).json({ error: err.message }));
});

app.get('/api/youtube/downloads', async (req, res) => {
  try {
    const { sessionId } = req.query;
    let query = 'SELECT * FROM youtube_downloads';
    const params = [];
    if (sessionId) { query += ' WHERE session_id = ?'; params.push(sessionId); }
    query += ' ORDER BY created_at DESC LIMIT 50';
    const [rows] = await db.execute(query, params);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== BOOKMARKS ROUTES ====================

app.post('/api/bookmarks', authMiddleware, async (req, res) => {
  try {
    const { videoId, videoName, videoUrl, position, duration, label } = req.body;
    const id = uuidv4();
    const userId = req.user?.id || null;
    const sessionId = req.headers['x-session-id'] || null;
    await db.execute(
      `INSERT INTO bookmarks (id, user_id, session_id, video_id, video_name, video_url, position_seconds, duration_seconds, label) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      sanitize([id, userId, sessionId, videoId, videoName || '', videoUrl || '', position || 0, duration || 0, label || ''])
    );
    logAction(req, 'bookmark_created', 'bookmarks', { bookmark_id: id, video_id: videoId });
    res.json({ success: true, bookmarkId: id });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/bookmarks', authMiddleware, async (req, res) => {
  try {
    const { sessionId } = req.query;
    const userId = req.user?.id || null;
    let query = 'SELECT b.*, v.name as db_video_name, v.file_size, v.thumbnail_url as db_thumbnail FROM bookmarks b LEFT JOIN videos v ON b.video_id = v.id WHERE 1=1';
    const params = [];
    if (userId) { query += ' AND b.user_id = ?'; params.push(userId); }
    else if (sessionId) { query += ' AND b.session_id = ?'; params.push(sessionId); }
    query += ' ORDER BY b.updated_at DESC';
    const [rows] = await db.execute(query, params);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/api/bookmarks/:id', async (req, res) => {
  try {
    const { position, duration, label, isCompleted } = req.body;
    await db.execute(
      `UPDATE bookmarks SET position_seconds = COALESCE(?, position_seconds), duration_seconds = COALESCE(?, duration_seconds), label = COALESCE(?, label), is_completed = COALESCE(?, is_completed), last_watched_at = NOW() WHERE id = ?`,
      [position, duration, label, isCompleted, req.params.id]
    );
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/bookmarks/:id', async (req, res) => {
  try {
    await db.execute('DELETE FROM bookmarks WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Resume: get last position for a video
app.get('/api/bookmarks/resume/:videoId', authMiddleware, async (req, res) => {
  try {
    const userId = req.user?.id || null;
    const sessionId = req.headers['x-session-id'] || null;
    const videoParam = decodeURIComponent(req.params.videoId);
    let query = 'SELECT * FROM bookmarks WHERE (video_id = ? OR video_name = ?)';
    const params = [videoParam, videoParam];
    if (userId) { query += ' AND user_id = ?'; params.push(userId); }
    else if (sessionId) { query += ' AND session_id = ?'; params.push(sessionId); }
    query += ' ORDER BY updated_at DESC LIMIT 1';
    const [rows] = await db.execute(query, params);
    res.json(rows.length > 0 ? rows[0] : null);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== TAGS ROUTES ====================

app.post('/api/tags', authMiddleware, async (req, res) => {
  try {
    const { name, color } = req.body;
    const id = uuidv4();
    const userId = req.user?.id || null;
    await db.execute('INSERT INTO tags (id, user_id, name, color) VALUES (?, ?, ?, ?)', [id, userId, name, color || '#3b82f6']);
    res.json({ success: true, tagId: id });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Tag already exists' });
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/tags', authMiddleware, async (req, res) => {
  try {
    const userId = req.user?.id || null;
    const sessionId = req.headers['x-session-id'] || null;
    let query = `SELECT t.*, (SELECT COUNT(*) FROM video_tags WHERE tag_id = t.id) as video_count FROM tags t WHERE 1=1`;
    const params = [];
    if (userId) { query += ' AND t.user_id = ?'; params.push(userId); }
    else if (sessionId) { query += ' AND t.user_id IS NULL'; }
    query += ' ORDER BY t.name';
    const [rows] = await db.execute(query, params);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/tags/:id', async (req, res) => {
  try {
    await db.execute('DELETE FROM tags WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/videos/:id/tags', async (req, res) => {
  try {
    const { tagIds } = req.body;
    const videoId = req.params.id;
    await db.execute('DELETE FROM video_tags WHERE video_id = ?', [videoId]);
    for (const tagId of tagIds) {
      await db.execute('INSERT IGNORE INTO video_tags (video_id, tag_id) VALUES (?, ?)', [videoId, tagId]);
    }
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/videos/:id/tags', async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT t.* FROM tags t JOIN video_tags vt ON t.id = vt.tag_id WHERE vt.video_id = ?`, [req.params.id]
    );
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== SEARCH ROUTE ====================

app.get('/api/search', async (req, res) => {
  try {
    const { q, type } = req.query;
    if (!q) return res.json({ videos: [], notes: [], tags: [], bookmarks: [], playlists: [] });
    const like = `%${q}%`;
    const results = {};

    if (!type || type === 'videos') {
      const [videos] = await db.execute('SELECT * FROM videos WHERE name LIKE ? ORDER BY created_at DESC LIMIT 20', [like]);
      results.videos = videos;
    }
    if (!type || type === 'notes') {
      const [notes] = await db.execute('SELECT n.*, v.name as video_name FROM notes n LEFT JOIN videos v ON n.video_id = v.id WHERE n.title LIKE ? OR n.content LIKE ? ORDER BY n.created_at DESC LIMIT 20', [like, like]);
      results.notes = notes;
    }
    if (!type || type === 'tags') {
      const [tags] = await db.execute('SELECT * FROM tags WHERE name LIKE ? ORDER BY name LIMIT 20', [like]);
      results.tags = tags;
    }
    if (!type || type === 'bookmarks') {
      const [bookmarks] = await db.execute('SELECT * FROM bookmarks WHERE video_name LIKE ? OR label LIKE ? ORDER BY updated_at DESC LIMIT 20', [like, like]);
      results.bookmarks = bookmarks;
    }
    if (!type || type === 'playlists') {
      const [playlists] = await db.execute('SELECT * FROM playlists WHERE name LIKE ? OR description LIKE ? ORDER BY updated_at DESC LIMIT 20', [like, like]);
      results.playlists = playlists;
    }

    res.json(results);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== PLAYLISTS ROUTES ====================

app.post('/api/playlists', authMiddleware, async (req, res) => {
  try {
    const { name, description, isPublic } = req.body;
    const id = uuidv4();
    const userId = req.user?.id || null;
    const sessionId = req.headers['x-session-id'] || null;
    const shareToken = crypto.randomBytes(16).toString('hex');
    await db.execute(
      'INSERT INTO playlists (id, user_id, session_id, name, description, is_public, share_token) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, userId, sessionId, name, description || '', isPublic ? 1 : 0, shareToken]
    );
    res.json({ success: true, playlistId: id, shareToken });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/playlists', authMiddleware, async (req, res) => {
  try {
    const userId = req.user?.id || null;
    const sessionId = req.headers['x-session-id'] || null;
    let query = `SELECT p.*, 
      (SELECT COUNT(*) FROM playlist_videos WHERE playlist_id = p.id) as video_count,
      (SELECT GROUP_CONCAT(v.name SEPARATOR '||') FROM playlist_videos pv JOIN videos v ON pv.video_id = v.id WHERE pv.playlist_id = p.id ORDER BY pv.position LIMIT 5) as preview_names
      FROM playlists p WHERE 1=1`;
    const params = [];
    if (userId) { query += ' AND p.user_id = ?'; params.push(userId); }
    else if (sessionId) { query += ' AND p.session_id = ?'; params.push(sessionId); }
    query += ' ORDER BY p.updated_at DESC';
    const [rows] = await db.execute(query, params);
    rows.forEach(r => { r.preview_names = r.preview_names ? r.preview_names.split('||') : []; });
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/playlists/:id', async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT * FROM playlists WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Playlist not found' });
    const [videos] = await db.execute(
      `SELECT v.*, pv.position, pv.added_at FROM videos v JOIN playlist_videos pv ON v.id = pv.video_id WHERE pv.playlist_id = ? ORDER BY pv.position`,
      [req.params.id]
    );
    res.json({ ...rows[0], videos });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/playlists/:id/videos', async (req, res) => {
  try {
    const { videoId } = req.body;
    const [maxPos] = await db.execute('SELECT COALESCE(MAX(position), -1) + 1 as next_pos FROM playlist_videos WHERE playlist_id = ?', [req.params.id]);
    await db.execute('INSERT IGNORE INTO playlist_videos (playlist_id, video_id, position) VALUES (?, ?, ?)', [req.params.id, videoId, maxPos[0].next_pos]);
    await db.execute('UPDATE playlists SET updated_at = NOW() WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/playlists/:playlistId/videos/:videoId', async (req, res) => {
  try {
    await db.execute('DELETE FROM playlist_videos WHERE playlist_id = ? AND video_id = ?', [req.params.playlistId, req.params.videoId]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/playlists/:id', async (req, res) => {
  try {
    await db.execute('DELETE FROM playlists WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== SHARING ROUTES ====================

app.post('/api/share', async (req, res) => {
  try {
    const { videoId, playlistId, password, maxViews, expiresIn, videoName, videoUrl, expiryHours } = req.body;
    const id = uuidv4();
    const token = crypto.randomBytes(16).toString('hex');
    const userId = req.user?.id || null;
    let expiresAt = null;
    const expiresInHours = expiresIn || expiryHours;
    if (expiresInHours) {
      expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);
    }
    const pwdHash = password ? await bcrypt.hash(password, 10) : null;
    await db.execute(
      'INSERT INTO share_links (id, video_id, playlist_id, video_name, video_url, token, created_by, password_hash, max_views, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      sanitize([id, videoId || null, playlistId || null, videoName || '', videoUrl || '', token, userId, pwdHash, maxViews || 0, expiresAt])
    );
    res.json({ success: true, shareUrl: `/share/${token}`, token, videoName: videoName || '', videoUrl: videoUrl || '' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/share/:token', async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT * FROM share_links WHERE token = ? AND is_active = 1', [req.params.token]);
    if (rows.length === 0) return res.status(404).json({ error: 'Share link not found or expired' });
    const link = rows[0];
    if (link.expires_at && new Date(link.expires_at) < new Date()) return res.status(410).json({ error: 'Share link expired' });
    if (link.max_views > 0 && link.view_count >= link.max_views) return res.status(410).json({ error: 'Max views reached' });

    await db.execute('UPDATE share_links SET view_count = view_count + 1 WHERE id = ?', [link.id]);

    if (link.video_id) {
      const [videos] = await db.execute('SELECT * FROM videos WHERE id = ?', [link.video_id]);
      const videoData = videos[0] || { id: link.video_id, name: link.video_name, file_path: link.video_url };
      res.json({ type: 'video', data: videoData, requiresPassword: !!link.password_hash });
    } else if (link.video_name || link.video_url) {
      res.json({ type: 'video', data: { name: link.video_name, url: link.video_url }, requiresPassword: !!link.password_hash });
    } else if (link.playlist_id) {
      const [playlists] = await db.execute('SELECT * FROM playlists WHERE id = ?', [link.playlist_id]);
      const [videos] = await db.execute(
        `SELECT v.*, pv.position FROM videos v JOIN playlist_videos pv ON v.id = pv.video_id WHERE pv.playlist_id = ? ORDER BY pv.position`, [link.playlist_id]
      );
      res.json({ type: 'playlist', data: { ...playlists[0], videos }, requiresPassword: !!link.password_hash });
    } else {
      res.json({ type: 'video', data: { name: link.video_name, url: link.video_url }, requiresPassword: !!link.password_hash });
    }
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/share/:token/verify', async (req, res) => {
  try {
    const { password } = req.body;
    const [rows] = await db.execute('SELECT password_hash FROM share_links WHERE token = ?', [req.params.token]);
    if (rows.length === 0) return res.status(404).json({ error: 'Not found' });
    if (!rows[0].password_hash) return res.json({ success: true });
    const valid = await bcrypt.compare(password, rows[0].password_hash);
    if (!valid) return res.status(401).json({ error: 'Invalid password' });
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== VIDEO VIEW TRACKING ====================

app.post('/api/video-views', async (req, res) => {
  try {
    const { videoId, sessionId, totalDuration } = req.body;
    const [result] = await db.execute('INSERT INTO video_views (video_id, session_id, total_duration) VALUES (?, ?, ?)', sanitize([videoId, sessionId, totalDuration || 0]));
    logAction(req, 'video_view_started', 'tracking', { video_id: videoId });
    res.json({ success: true, viewId: result.insertId });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/api/video-views/:viewId', async (req, res) => {
  try {
    const { durationWatched, watchPercentage, pausedCount, seekedCount, speedChanges, maxVolume, fullscreen, pip, loop, avgSpeed, eofReached } = req.body;
    await db.execute(
      `UPDATE video_views SET ended_at = NOW(), duration_watched = ?, watch_percentage = ?, paused_count = ?, seeked_count = ?, speed_changes = ?, max_volume_level = ?, fullscreen_used = ?, pip_used = ?, loop_used = ?, average_playback_speed = ?, eof_reached = ? WHERE id = ?`,
      [durationWatched, watchPercentage, pausedCount, seekedCount, speedChanges, maxVolume, fullscreen, pip, loop, avgSpeed, eofReached, req.params.viewId]
    );
    logAction(req, 'video_view_ended', 'tracking', { view_id: req.params.viewId, watchPercentage });
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/video-views', async (req, res) => {
  try {
    const { sessionId, limit: lim } = req.query;
    let query = `SELECT vv.*, v.name as video_name, v.is_demo FROM video_views vv LEFT JOIN videos v ON vv.video_id = v.id`;
    const params = [];
    if (sessionId) { query += ' WHERE vv.session_id = ?'; params.push(sessionId); }
    query += ` ORDER BY vv.started_at DESC LIMIT ${parseInt(lim) || 100}`;
    const [rows] = await db.execute(query, params);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/video-views/stats', async (req, res) => {
  try {
    const [rows] = await db.execute(`
      SELECT v.id, v.name, v.is_demo,
        COUNT(vv.id) as total_views,
        SUM(vv.duration_watched) as total_watch_time,
        AVG(vv.watch_percentage) as avg_watch_pct,
        MAX(vv.started_at) as last_watched,
        MAX(vv.duration_watched) as best_session_time
      FROM videos v LEFT JOIN video_views vv ON v.id = vv.video_id
      GROUP BY v.id ORDER BY total_watch_time DESC
    `);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== NOTES ROUTES ====================

app.post('/api/notes', async (req, res) => {
  try {
    const { videoId, sessionId, title, content, timestamp, color } = req.body;
    const id = uuidv4();
    await db.execute('INSERT INTO notes (id, video_id, session_id, title, content, timestamp_seconds, color) VALUES (?, ?, ?, ?, ?, ?, ?)', sanitize([id, videoId, sessionId, title || '', content || '', timestamp || 0, color || '#3b82f6']));
    if (sessionId) await db.execute('UPDATE sessions SET total_notes_created = total_notes_created + 1 WHERE id = ?', [sessionId]);
    logAction(req, 'note_created', 'notes', { note_id: id, video_id: videoId });
    res.json({ success: true, noteId: id });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/notes', async (req, res) => {
  try {
    const { videoId, sessionId } = req.query;
    let query = 'SELECT * FROM notes WHERE 1=1';
    const params = [];
    if (videoId) { query += ' AND video_id = ?'; params.push(videoId); }
    if (sessionId) { query += ' AND session_id = ?'; params.push(sessionId); }
    query += ' ORDER BY timestamp_seconds ASC';
    const [rows] = await db.execute(query, params);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/api/notes/:id', async (req, res) => {
  try {
    const { title, content, color, isPinned } = req.body;
    await db.execute('UPDATE notes SET title = COALESCE(?, title), content = COALESCE(?, content), color = COALESCE(?, color), is_pinned = COALESCE(?, is_pinned) WHERE id = ?', [title, content, color, isPinned, req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/notes/:id', async (req, res) => {
  try {
    await db.execute('DELETE FROM notes WHERE id = ?', [req.params.id]);
    logAction(req, 'note_deleted', 'notes', { note_id: req.params.id });
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/notes/:id/view', async (req, res) => {
  try {
    await db.execute('UPDATE notes SET view_count = view_count + 1, last_viewed_at = NOW() WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== ANNOTATIONS ====================

app.post('/api/annotations', async (req, res) => {
  try {
    const { videoId, sessionId, text, timestamp, duration } = req.body;
    const id = uuidv4();
    await db.execute('INSERT INTO annotations (id, video_id, session_id, text, timestamp_seconds, duration_seconds) VALUES (?, ?, ?, ?, ?, ?)', sanitize([id, videoId, sessionId, text, timestamp, duration || 3.0]));
    if (sessionId) await db.execute('UPDATE sessions SET total_annotations_added = total_annotations_added + 1 WHERE id = ?', [sessionId]);
    logAction(req, 'annotation_created', 'annotations', { annotation_id: id, video_id: videoId });
    res.json({ success: true, annotationId: id });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/annotations', async (req, res) => {
  try {
    const { videoId, sessionId } = req.query;
    let query = 'SELECT * FROM annotations WHERE 1=1';
    const params = [];
    if (videoId) { query += ' AND video_id = ?'; params.push(videoId); }
    if (sessionId) { query += ' AND session_id = ?'; params.push(sessionId); }
    query += ' ORDER BY timestamp_seconds ASC';
    const [rows] = await db.execute(query, params);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/annotations/:id', async (req, res) => {
  try { await db.execute('DELETE FROM annotations WHERE id = ?', [req.params.id]); res.json({ success: true }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/annotations/:id/view', async (req, res) => {
  try { await db.execute('UPDATE annotations SET view_count = view_count + 1, last_viewed_at = NOW() WHERE id = ?', [req.params.id]); res.json({ success: true }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== SNAPSHOTS ====================

app.post('/api/snapshots', async (req, res) => {
  try {
    const { videoId, sessionId, imageData, timestamp, filters } = req.body;
    const id = uuidv4();
    await db.execute('INSERT INTO snapshots (id, video_id, session_id, image_data, timestamp_seconds, video_filters) VALUES (?, ?, ?, ?, ?, ?)', sanitize([id, videoId, sessionId, imageData, timestamp || 0, filters || '']));
    if (sessionId) await db.execute('UPDATE sessions SET total_snapshots_taken = total_snapshots_taken + 1 WHERE id = ?', [sessionId]);
    logAction(req, 'snapshot_taken', 'snapshots', { snapshot_id: id, video_id: videoId });
    res.json({ success: true, snapshotId: id });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/snapshots', async (req, res) => {
  try {
    const { videoId, sessionId } = req.query;
    let query = 'SELECT id, video_id, session_id, timestamp_seconds, video_filters, download_count, created_at FROM snapshots WHERE 1=1';
    const params = [];
    if (videoId) { query += ' AND video_id = ?'; params.push(videoId); }
    if (sessionId) { query += ' AND session_id = ?'; params.push(sessionId); }
    query += ' ORDER BY created_at DESC';
    const [rows] = await db.execute(query, params);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/snapshots/:id', async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT * FROM snapshots WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Not found' });
    await db.execute('UPDATE snapshots SET download_count = download_count + 1 WHERE id = ?', [req.params.id]);
    res.json(rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/snapshots/:id', async (req, res) => {
  try { await db.execute('DELETE FROM snapshots WHERE id = ?', [req.params.id]); res.json({ success: true }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== PLAYER SETTINGS ====================

app.post('/api/settings', async (req, res) => {
  try {
    const { sessionId, videoId, ...settings } = req.body;
    const existing = await db.execute('SELECT id FROM player_settings WHERE session_id = ? AND (video_id = ? OR video_id IS NULL)', [sessionId, videoId]);
    if (existing[0].length > 0) {
      await db.execute('UPDATE player_settings SET brightness=?, contrast=?, saturation=?, blur=?, grayscale=?, sepia=?, aspect_ratio=?, playback_speed=?, volume=?, eq_bass=?, eq_mid=?, eq_treble=?, eq_preset=?, loop_enabled=? WHERE id=?', [settings.brightness, settings.contrast, settings.saturation, settings.blur, settings.grayscale, settings.sepia, settings.aspectRatio, settings.playbackSpeed, settings.volume, settings.eqBass, settings.eqMid, settings.eqTreble, settings.eqPreset, settings.loopEnabled, existing[0][0].id]);
    } else {
      await db.execute('INSERT INTO player_settings (session_id, video_id, brightness, contrast, saturation, blur, grayscale, sepia, aspect_ratio, playback_speed, volume, eq_bass, eq_mid, eq_treble, eq_preset, loop_enabled) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [sessionId, videoId, settings.brightness, settings.contrast, settings.saturation, settings.blur, settings.grayscale, settings.sepia, settings.aspectRatio, settings.playbackSpeed, settings.volume, settings.eqBass, settings.eqMid, settings.eqTreble, settings.eqPreset, settings.loopEnabled]);
    }
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/settings', async (req, res) => {
  try {
    const { sessionId } = req.query;
    const [rows] = await db.execute('SELECT * FROM player_settings WHERE session_id = ? ORDER BY updated_at DESC LIMIT 1', [sessionId]);
    res.json(rows.length > 0 ? rows[0] : {});
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== ACTION LOGS ====================

app.post('/api/logs', async (req, res) => {
  try {
    const { sessionId, videoId, eventType, category, data } = req.body;
    await db.execute('INSERT INTO action_logs (session_id, video_id, event_type, event_category, event_data, ip_address, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?)', [sessionId, videoId, eventType, category, JSON.stringify(data), req.ip, req.get('user-agent')]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/logs', async (req, res) => {
  try {
    const { sessionId, videoId, category, eventType, limit, offset } = req.query;
    let query = 'SELECT * FROM action_logs WHERE 1=1';
    const params = [];
    if (sessionId) { query += ' AND session_id = ?'; params.push(sessionId); }
    if (videoId) { query += ' AND video_id = ?'; params.push(videoId); }
    if (category) { query += ' AND event_category = ?'; params.push(category); }
    if (eventType) { query += ' AND event_type = ?'; params.push(eventType); }
    query += ' ORDER BY created_at DESC';
    query += ` LIMIT ${parseInt(limit) || 100} OFFSET ${parseInt(offset) || 0}`;
    const [rows] = await db.execute(query, params);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/logs/stats', async (req, res) => {
  try {
    const [eventStats] = await db.execute('SELECT event_type, event_category, COUNT(*) as count FROM action_logs GROUP BY event_type, event_category ORDER BY count DESC');
    const [recentActivity] = await db.execute('SELECT DATE(created_at) as date, COUNT(*) as events FROM action_logs GROUP BY DATE(created_at) ORDER BY date DESC LIMIT 30');
    const [totalLogs] = await db.execute('SELECT COUNT(*) as total FROM action_logs');
    res.json({ totalLogs: totalLogs[0].total, eventStats, recentActivity });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== ANALYTICS ====================

app.get('/api/analytics/dashboard', async (req, res) => {
  try {
    const [totalSessions] = await db.execute('SELECT COUNT(*) as count FROM sessions');
    const [totalVideos] = await db.execute('SELECT COUNT(*) as count FROM videos');
    const [totalViews] = await db.execute('SELECT COUNT(*) as count FROM video_views');
    const [totalNotes] = await db.execute('SELECT COUNT(*) as count FROM notes');
    const [totalAnnotations] = await db.execute('SELECT COUNT(*) as count FROM annotations');
    const [totalSnapshots] = await db.execute('SELECT COUNT(*) as count FROM snapshots');
    const [totalLogs] = await db.execute('SELECT COUNT(*) as count FROM action_logs');
    const [avgWatchTime] = await db.execute('SELECT AVG(duration_watched) as avg_time, AVG(watch_percentage) as avg_percentage FROM video_views WHERE ended_at IS NOT NULL');
    const [topVideos] = await db.execute('SELECT v.name, COUNT(vv.id) as views, AVG(vv.watch_percentage) as avg_watch_pct FROM videos v LEFT JOIN video_views vv ON v.id = vv.video_id GROUP BY v.id ORDER BY views DESC LIMIT 5');
    const [notesByVideo] = await db.execute('SELECT v.name, COUNT(n.id) as note_count FROM videos v LEFT JOIN notes n ON v.id = n.video_id GROUP BY v.id ORDER BY note_count DESC LIMIT 5');
    const [recentLogs] = await db.execute('SELECT event_type, event_category, created_at FROM action_logs ORDER BY created_at DESC LIMIT 20');
    const [sessionActivity] = await db.execute('SELECT DATE(created_at) as date, COUNT(*) as sessions FROM sessions GROUP BY DATE(created_at) ORDER BY date DESC LIMIT 30');

    res.json({
      totals: { sessions: totalSessions[0].count, videos: totalVideos[0].count, views: totalViews[0].count, notes: totalNotes[0].count, annotations: totalAnnotations[0].count, snapshots: totalSnapshots[0].count, logs: totalLogs[0].count },
      watchAnalytics: { avgWatchTime: avgWatchTime[0].avg_time || 0, avgWatchPercentage: avgWatchTime[0].avg_watch_pct || 0 },
      topVideos, notesByVideo, recentLogs, sessionActivity
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== ADMIN ====================

// Aliases for frontend admin panel
app.delete('/api/admin/data', async (req, res) => {
  try {
    await db.execute('DELETE FROM action_logs');
    await db.execute('DELETE FROM video_views');
    await db.execute('DELETE FROM annotations');
    await db.execute('DELETE FROM snapshots');
    await db.execute('DELETE FROM notes');
    await db.execute('DELETE FROM videos');
    await db.execute('DELETE FROM player_settings');
    await db.execute('DELETE FROM sessions');
    await db.execute('DELETE FROM bookmarks');
    await db.execute('DELETE FROM youtube_downloads');
    await db.execute('DELETE FROM playlists');
    await db.execute('DELETE FROM share_links');
    res.json({ success: true, message: 'All data cleared' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/admin/export', async (req, res) => {
  try {
    const [videos] = await db.execute('SELECT * FROM videos');
    const [notes] = await db.execute('SELECT * FROM notes');
    const [logs] = await db.execute('SELECT * FROM action_logs ORDER BY created_at DESC LIMIT 1000');
    const [views] = await db.execute('SELECT * FROM video_views');
    const [snapshots] = await db.execute('SELECT id, video_id, session_id, timestamp_seconds, download_count, created_at FROM snapshots');
    const [bookmarks] = await db.execute('SELECT * FROM bookmarks');
    const [playlists] = await db.execute('SELECT * FROM playlists');
    const [downloads] = await db.execute('SELECT * FROM youtube_downloads');
    res.json({ exported_at: new Date().toISOString(), videos, notes, logs, views, snapshots, bookmarks, playlists, downloads });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/admin/logs', async (req, res) => {
  try {
    const [logs] = await db.execute('SELECT * FROM action_logs ORDER BY created_at DESC LIMIT 100');
    res.json({ logs });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/logs/clear-all', async (req, res) => {
  try {
    await db.execute('DELETE FROM action_logs');
    await db.execute('DELETE FROM video_views');
    await db.execute('DELETE FROM annotations');
    await db.execute('DELETE FROM snapshots');
    await db.execute('DELETE FROM notes');
    await db.execute('DELETE FROM videos');
    await db.execute('DELETE FROM player_settings');
    await db.execute('DELETE FROM sessions');
    await db.execute('DELETE FROM bookmarks');
    await db.execute('DELETE FROM youtube_downloads');
    await db.execute('DELETE FROM playlists');
    await db.execute('DELETE FROM share_links');
    res.json({ success: true, message: 'All data cleared' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/export/all', async (req, res) => {
  try {
    const [videos] = await db.execute('SELECT * FROM videos');
    const [notes] = await db.execute('SELECT * FROM notes');
    const [logs] = await db.execute('SELECT * FROM action_logs ORDER BY created_at DESC LIMIT 1000');
    const [views] = await db.execute('SELECT * FROM video_views');
    const [snapshots] = await db.execute('SELECT id, video_id, session_id, timestamp_seconds, download_count, created_at FROM snapshots');
    const [bookmarks] = await db.execute('SELECT * FROM bookmarks');
    const [playlists] = await db.execute('SELECT * FROM playlists');
    const [downloads] = await db.execute('SELECT * FROM youtube_downloads');
    res.json({ exported_at: new Date().toISOString(), videos, notes, logs, views, snapshots, bookmarks, playlists, downloads });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ==================== WEBSOCKET (Socket.IO) ====================

io = require('socket.io')(server, { cors: { origin: '*' } });

const connectedUsers = new Map();

io.on('connection', (socket) => {
  console.log('[WS] Client connected:', socket.id);

  socket.on('user:join', (data) => {
    connectedUsers.set(socket.id, { ...data, joinedAt: Date.now() });
    io.emit('users:count', connectedUsers.size);
    io.emit('users:list', Array.from(connectedUsers.values()));
  });

  socket.on('video:play', (data) => {
    socket.broadcast.emit('video:play', data);
  });

  socket.on('video:pause', (data) => {
    socket.broadcast.emit('video:pause', data);
  });

  socket.on('video:seek', (data) => {
    socket.broadcast.emit('video:seek', data);
  });

  socket.on('chat:message', (data) => {
    io.emit('chat:message', { ...data, timestamp: Date.now() });
  });

  socket.on('cursor:move', (data) => {
    socket.broadcast.emit('cursor:move', { ...data, socketId: socket.id });
  });

  socket.on('disconnect', () => {
    connectedUsers.delete(socket.id);
    io.emit('users:count', connectedUsers.size);
    io.emit('users:list', Array.from(connectedUsers.values()));
    console.log('[WS] Client disconnected:', socket.id);
  });
});

// ==================== CATCH ALL ====================

app.get(/^\/(?!.*\.\w+$).*/, (req, res) => {
  const reactIndex = path.join(__dirname, 'frontend', 'dist', 'index.html');
  if (fs.existsSync(reactIndex)) {
    res.sendFile(reactIndex);
  } else {
    res.sendFile(path.join(__dirname, 'index.html'));
  }
});

// ==================== STARTUP ====================

async function startServer() {
  const dbReady = await initDB();
  if (!dbReady) {
    console.error('[SERVER] Cannot start without database. Exiting.');
    process.exit(1);
  }

  db = await mysql.createConnection({ ...DB_CONFIG, database: DB_NAME });
  console.log('[SERVER] MySQL connection established');

  server.listen(PORT, () => {
    console.log(`\n[CineFlow Pro v3.0] Server running at http://localhost:${PORT}`);
    console.log(`[CineFlow Pro v3.0] MySQL: ${process.env.DB_HOST}:${process.env.DB_PORT}/${DB_NAME}`);
    console.log(`[CineFlow Pro v3.0] WebSocket: enabled`);
    console.log(`[CineFlow Pro v3.0] Features: Auth | YT Download | Bookmarks | Tags | Playlists | Search | Share | WebSocket\n`);
  });
}

startServer();
