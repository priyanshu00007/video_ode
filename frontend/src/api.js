const API_BASE = '';

async function request(method, path, body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  const token = localStorage.getItem('vivid_jwt');
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;
  const sid = window._sessionId;
  if (sid) opts.headers['x-session-id'] = sid;
  const vid = window._currentVideoId;
  if (vid) opts.headers['x-video-id'] = vid;
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res = await fetch(API_BASE + path, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export const API = {
  get: (path) => request('GET', path),
  post: (path, body) => request('POST', path, body),
  put: (path, body) => request('PUT', path, body),
  delete: (path) => request('DELETE', path),
  upload: async (path, formData) => {
    const opts = { method: 'POST', body: formData };
    const token = localStorage.getItem('vivid_jwt');
    if (token) opts.headers = { 'Authorization': 'Bearer ' + token };
    const res = await fetch(API_BASE + path, opts);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  },
  text: async (path) => {
    const opts = {};
    const token = localStorage.getItem('vivid_jwt');
    if (token) opts.headers = { 'Authorization': 'Bearer ' + token };
    const res = await fetch(API_BASE + path, opts);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  }
};
export default API;
