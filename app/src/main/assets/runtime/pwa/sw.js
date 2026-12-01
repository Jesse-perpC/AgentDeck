/* AgentDeck service worker — offline shell with versioned caches.
   Bump CACHE_VERSION whenever the shell assets change. */
const CACHE_VERSION = 'agentdeck-v2';
const SHELL = [
    '/',
    '/index.html',
    '/styles.css',
    '/manifest.json',
    '/icon.svg',
    '/js/core.js',
    '/js/terminal.js',
    '/js/agents.js',
    '/js/palette.js',
    '/js/app.js'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches
            .open(CACHE_VERSION)
            .then((cache) => cache.addAll(SHELL))
            .then(() => self.skipWaiting())
            .catch(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))
                )
            )
            .then(() => self.clients.claim())
    );
});

function isBypassed(url) {
    return (
        url.pathname === '/health' ||
        url.pathname.startsWith('/api/') ||
        url.pathname.startsWith('/proxy/') ||
        url.pathname === '/sw.js'
    );
}

function putInCache(request, response) {
    if (!response || response.status !== 200 || response.type === 'opaque') return;
    const copy = response.clone();
    caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy)).catch(() => {});
}

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;

    let url;
    try {
        url = new URL(request.url);
    } catch (_) {
        return;
    }
    if (url.origin !== self.location.origin || isBypassed(url)) return;

    // Navigations: fresh HTML first, cached shell as the offline fallback.
    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request)
                .then((response) => {
                    putInCache(request, response);
                    return response;
                })
                .catch(() =>
                    caches
                        .match(request)
                        .then((cached) => cached || caches.match('/index.html'))
                        .then((cached) => cached || caches.match('/'))
                )
        );
        return;
    }

    // Static assets: serve from cache, refresh in the background.
    event.respondWith(
        caches.match(request).then((cached) => {
            const network = fetch(request)
                .then((response) => {
                    putInCache(request, response);
                    return response;
                })
                .catch(() => cached);
            return cached || network;
        })
    );
});
