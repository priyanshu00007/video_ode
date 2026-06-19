const CACHE_NAME = 'vividplayer-v2';
const STATIC_CACHE = 'vividplayer-static-v2';
const API_CACHE = 'vividplayer-api-v2';
const DYNAMIC_CACHE = 'vividplayer-dynamic-v2';

const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  'https://cdn.tailwindcss.com',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/webfonts/fa-solid-900.woff2',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/webfonts/fa-regular-400.woff2',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/webfonts/fa-brands-400.woff2'
];

const API_PATHS = ['/api/'];
const MAX_DYNAMIC_CACHE_ITEMS = 50;

// Install: pre-cache all static assets
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then(cache => {
      return cache.addAll(STATIC_ASSETS).catch(err => {
        console.warn('[SW] Some static assets failed to cache:', err.message);
        return Promise.resolve();
      });
    }).then(() => {
      return caches.open(CACHE_NAME);
    }).then(() => {
      console.log('[SW] Installed and cached static assets');
      return self.skipWaiting();
    })
  );
});

// Activate: clean old caches
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames
          .filter(name => name !== STATIC_CACHE && name !== API_CACHE && name !== DYNAMIC_CACHE && name !== CACHE_NAME)
          .map(name => caches.delete(name))
      );
    }).then(() => {
      console.log('[SW] Activated - old caches cleaned');
      return self.clients.claim();
    })
  );
});

// Helper: is this an API request?
function isApiRequest(url) {
  return API_PATHS.some(path => url.pathname.startsWith(path));
}

// Helper: is this a static/CDN asset?
function isStaticAsset(url) {
  return STATIC_ASSETS.some(asset => url.href.includes(asset)) ||
         url.href.includes('tailwindcss') ||
         url.href.includes('font-awesome') ||
         url.href.includes('fontawesome') ||
         url.origin === self.location.origin && (
           url.pathname === '/' ||
           url.pathname === '/index.html' ||
           url.pathname.startsWith('/icons/') ||
           url.pathname === '/manifest.json'
         );
}

// Helper: network-first strategy
async function networkFirst(request) {
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok) {
      const cache = await caches.open(DYNAMIC_CACHE);
      const cloned = networkResponse.clone();
      cache.put(request, cloned);
      trimCache(DYNAMIC_CACHE, MAX_DYNAMIC_CACHE_ITEMS);
      return networkResponse;
    }
    throw new Error('Network response not ok');
  } catch (err) {
    const cachedResponse = await caches.match(request);
    if (cachedResponse) return cachedResponse;
    if (request.headers.get('Accept')?.includes('json')) {
      return new Response(JSON.stringify({ offline: true, error: 'Offline - data unavailable' }), {
        headers: { 'Content-Type': 'application/json' }
      });
    }
    throw err;
  }
}

// Helper: cache-first for static assets
async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  try {
    const network = await fetch(request);
    if (network && network.ok) {
      const cache = await caches.open(STATIC_CACHE);
      cache.put(request, network.clone());
      return network;
    }
    return network;
  } catch (err) {
    if (request.destination === 'document') {
      const fallback = await caches.match('/');
      if (fallback) return fallback;
    }
    throw err;
  }
}

// Helper: trim cache to max items
async function trimCache(cacheName, maxItems) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxItems) {
    await cache.delete(keys[0]);
  }
}

// Background Sync for queued API calls
async function processSyncQueue() {
  try {
    const cache = await caches.open('sync-queue');
    const requests = await cache.keys();
    
    for (const request of requests) {
      try {
        const response = await fetch(request);
        if (response.ok) {
          await cache.delete(request);
          console.log('[SW] Sync success:', request.url);
        }
      } catch (err) {
        console.warn('[SW] Sync failed, will retry:', request.url);
        return; // Stop processing - will retry on next sync event
      }
    }
  } catch (err) {
    console.warn('[SW] Sync queue processing error:', err);
  }
}

self.addEventListener('sync', event => {
  if (event.tag === 'sync-api-queue') {
    event.waitUntil(processSyncQueue());
  }
});

// Message handler - for storing API calls offline
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'QUEUE_API_REQUEST') {
    const request = event.data.request;
    caches.open('sync-queue').then(cache => {
      const fakeRequest = new Request(request.url, {
        method: request.method,
        headers: new Headers(request.headers),
        body: request.body ? JSON.stringify(request.body) : null
      });
      cache.put(fakeRequest, new Response('queued'));
    });
  }
});

// Fetch handler
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // Handle API requests specially
  if (isApiRequest(url)) {
    if (event.request.method === 'GET') {
      event.respondWith(networkFirst(event.request));
    } else {
      // POST/PUT/DELETE - try network, if offline queue for later
      event.respondWith(
        fetch(event.request).catch(() => {
          // Store request in sync queue
          return event.request.clone().text().then(body => {
            const msg = {
              type: 'QUEUE_API_REQUEST',
              request: {
                url: event.request.url,
                method: event.request.method,
                headers: Object.fromEntries(event.request.headers.entries()),
                body: body ? JSON.parse(body) : null
              }
            };
            self.clients.matchAll().then(clients => {
              clients.forEach(client => client.postMessage(msg));
            });
            return new Response(JSON.stringify({ offline: true, queued: true }), {
              headers: { 'Content-Type': 'application/json' }
            });
          });
        })
      );
    }
    return;
  }

  // Static assets - cache first
  if (isStaticAsset(url)) {
    event.respondWith(cacheFirst(event.request));
    return;
  }

  // Everything else - network first with cache fallback
  event.respondWith(
    networkFirst(event.request).catch(() => {
      return caches.match(event.request);
    })
  );
});
