export function formatTime(seconds) {
  if (isNaN(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function normalizeYoutubeUrl(url) {
  let u = url.trim();
  u = u.replace(/^https?:\/\/(www\.)?youtu\.be\//, 'https://www.youtube.com/watch?v=');
  u = u.replace(/^https?:\/\/(www\.)?youtube\.com\/embed\//, 'https://www.youtube.com/watch?v=');
  u = u.replace(/^https?:\/\/(www\.)?youtube\.com\/shorts\//, 'https://www.youtube.com/watch?v=');
  if (u.includes('youtube.com') && !u.includes('watch?')) {
    const m = u.match(/[?&]v=([\w-]+)/);
    if (m) u = 'https://www.youtube.com/watch?v=' + m[1];
  }
  return u;
}

export function isYoutubeUrl(url) {
  return /(youtube\.com|youtu\.be)/i.test(url);
}

export function getYoutubeId(url) {
  const m = url.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]+)/);
  return m ? m[1] : null;
}

export function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}
