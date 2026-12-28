/* Quiz Game service worker — app-shell caching for installable PWA.
   Navigations: network-first (always fresh), fall back to cache offline.
   Hashed build assets (/assets/*): stale-while-revalidate.
   Everything else (images, icons, manifest): network-first so updated
   artwork is never stuck behind an old cache entry. */
const CACHE = 'quiz-shell-v2';
const SHELL = ['./', './index.html', './manifest.webmanifest'];

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))),
        ).then(() => self.clients.claim()),
    );
});

self.addEventListener('fetch', (e) => {
    const url = new URL(e.request.url);
    if (e.request.method !== 'GET' || url.origin !== location.origin) return;

    // navigations → network first, cache fallback
    if (e.request.mode === 'navigate') {
        e.respondWith(
            fetch(e.request)
                .then((res) => {
                    const copy = res.clone();
                    caches.open(CACHE).then((c) => c.put('./index.html', copy));
                    return res;
                })
                .catch(() => caches.match('./index.html')),
        );
        return;
    }

    // version.json must always be fresh — never serve it from cache,
    // otherwise the update banner can get stuck
    if (url.pathname.endsWith('version.json')) {
        e.respondWith(fetch(e.request));
        return;
    }

    // hashed build output → stale-while-revalidate (safe: names change per build)
    if (url.pathname.includes('/assets/')) {
        e.respondWith(
            caches.match(e.request).then((hit) => {
                const fetched = fetch(e.request).then((res) => {
                    if (res.ok) {
                        const copy = res.clone();
                        caches.open(CACHE).then((c) => c.put(e.request, copy));
                    }
                    return res;
                });
                return hit || fetched;
            }),
        );
        return;
    }

    // non-hashed public files (trophy.png, solo.png, icons…) → network-first
    // so artwork updates show up immediately instead of serving stale cache
    e.respondWith(
        fetch(e.request)
            .then((res) => {
                if (res.ok) {
                    const copy = res.clone();
                    caches.open(CACHE).then((c) => c.put(e.request, copy));
                }
                return res;
            })
            .catch(() => caches.match(e.request)),
    );
});
