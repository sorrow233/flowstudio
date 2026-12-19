/* Flow Studio Service Worker
 * 由 vite.config.js 中的 flowServiceWorker 插件在构建时生成 dist/sw.js。
 * 目标：iPhone Safari 断网 / 弱网时依旧能打开、刷新、切换页面并编辑本地数据（Yjs + IndexedDB）。
 */
const BUILD_ID = "2.12.3-mvt1bv6h-girl2";
const PRECACHE_URLS = [
    "/apple-touch-icon.png",
    "/assets/AdvancedDevModule-CpZ5Nbo1.js",
    "/assets/CommandCenterModule-5hSnhxVK.js",
    "/assets/ConfirmDialog-DkLgsgUY.js",
    "/assets/DataCenterModule-BH7yt34d.js",
    "/assets/InspirationArchiveModule-QZqGcQ5N.js",
    "/assets/InspirationItem-DXAZp4PK.js",
    "/assets/InspirationModule-BD2QUQPk.js",
    "/assets/InspirationModule-CxjnLxJK.css",
    "/assets/ShareReceiver-DbZP5mO5.js",
    "/assets/ShareViewPage-DT0IBnG4.js",
    "/assets/UserIdentityPage-CXhkdxs_.js",
    "/assets/constants-CzkjbXBT.js",
    "/assets/date-vendor-CCcOjgGj.js",
    "/assets/firebase-analytics-vendor-Db9oqVxr.js",
    "/assets/firebase-auth-vendor-B1xsL257.js",
    "/assets/firebase-core-vendor-qGwuV-EG.js",
    "/assets/firebase-firestore-vendor-T5FZ8jRV.js",
    "/assets/index-7d0Sx8_j.css",
    "/assets/index-C-EuL4P8.js",
    "/assets/react-vendor-D_9h4UBc.js",
    "/assets/shareService-BGfptLlJ.js",
    "/assets/sync-vendor-BIwntT57.js",
    "/assets/ui-vendor--rqqF6tp.js",
    "/assets/usePageTitle-CAs1V6XX.js",
    "/assets/utils-vendor-D8aEg3BZ.js",
    "/assets/vendor-_sfmkpmC.js",
    "/favicon-16x16.png",
    "/favicon-32x32.png",
    "/icon-192.png",
    "/site.webmanifest"
];

const CACHE_PREFIX = 'flowstudio-';
const SHELL_CACHE = `${CACHE_PREFIX}shell-${BUILD_ID}`;
const RUNTIME_CACHE = `${CACHE_PREFIX}runtime-v1`;
const FONT_CACHE = `${CACHE_PREFIX}fonts-v1`;
const IMAGE_CACHE = `${CACHE_PREFIX}images-v1`;
const APP_SHELL_URL = '/';

// 弱网下 Safari 的请求可能挂很久，超过这个时间就先用缓存的壳页面，网络结果到了再静默更新缓存。
const NAVIGATION_TIMEOUT_MS = 2500;
const MAX_IMAGE_ENTRIES = 300;
const MAX_RUNTIME_ENTRIES = 120;

const FONT_HOSTS = new Set(['fonts.googleapis.com', 'fonts.gstatic.com']);

// 模块脚本请求会带 Origin 头，若服务器返回 Vary: Origin，预缓存的响应就匹配不上；URL 自带 hash，忽略 Vary 是安全的。
const MATCH_OPTIONS = { ignoreVary: true };

// Safari 不接受 SW 返回带 redirected 标记的导航响应（会报“Response served by service worker has redirections”），
// 所以缓存前统一复制成一个干净的 Response。
async function toCleanResponse(response) {
    if (!response.redirected) return response;
    const body = await response.blob();
    return new Response(body, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
    });
}

function isCacheableHtml(response) {
    return response && response.ok && (response.headers.get('content-type') || '').includes('text/html');
}

function validAsset(path, response) {
    const type = (response.headers.get('content-type') || '').split(';')[0].trim();
    if (/\.m?js$/i.test(path)) return /^(application|text)\/(java|ecma)script$/i.test(type);
    if (/\.css$/i.test(path)) return /^text\/css$/i.test(type);
    return true;
}

// A Pages fallback can answer a missing module with a 200 HTML document.
// Retry on a different cache key, never cache or serve that document as code.
async function fetchAsset(request, path, init) {
    const response = await fetch(request, init);
    if (validAsset(path, response) && response.ok) return response;
    if (!/\.(m?js|css)$/i.test(path)) return response;
    const url = new URL(typeof request === 'string' ? request : request.url, self.location.origin);
    url.searchParams.set('asset-retry', BUILD_ID);
    const retry = await fetch(url.href, { cache: 'no-store', credentials: 'same-origin' });
    if (retry.ok && validAsset(path, retry)) return retry;
    return new Response(null, { status: 502, headers: { 'Cache-Control': 'no-store' } });
}

async function precacheShell() {
    const cache = await caches.open(SHELL_CACHE);

    const shellResponse = await fetch(APP_SHELL_URL, { cache: 'reload', credentials: 'same-origin' });
    if (!isCacheableHtml(shellResponse)) {
        throw new Error(`[SW] App shell precache failed: ${shellResponse.status}`);
    }
    await cache.put(APP_SHELL_URL, await toCleanResponse(shellResponse));

    // 逐个缓存，单个静态文件失败不拖垮整个安装（失败的文件会在运行时按需补齐）。
    await Promise.all(PRECACHE_URLS.map(async (url) => {
        try {
            const response = await fetchAsset(url, url, { cache: 'reload', credentials: 'same-origin' });
            if (response.ok && validAsset(url, response)) {
                await cache.put(url, await toCleanResponse(response));
            }
        } catch (error) {
            console.warn('[SW] Precache skipped:', url, error);
        }
    }));
}

self.addEventListener('install', (event) => {
    event.waitUntil(precacheShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys
            .filter((key) => key.startsWith(`${CACHE_PREFIX}shell-`) && key !== SHELL_CACHE)
            .map((key) => caches.delete(key)));
        await self.clients.claim();
    })());
});

self.addEventListener('message', (event) => {
    if (event.data?.type === 'FLOW_SW_SKIP_WAITING') {
        self.skipWaiting();
    }
});

async function trimCache(cacheName, maxEntries) {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length <= maxEntries) return;
    await Promise.all(keys.slice(0, keys.length - maxEntries).map((key) => cache.delete(key)));
}

async function matchShell() {
    const shellCache = await caches.open(SHELL_CACHE);
    return (await shellCache.match(APP_SHELL_URL, MATCH_OPTIONS))
        || (await caches.match(APP_SHELL_URL, MATCH_OPTIONS))
        || (await caches.match('/index.html', MATCH_OPTIONS));
}

async function handleNavigation(event) {
    const networkPromise = fetch(event.request)
        .then(async (response) => {
            if (isCacheableHtml(response)) {
                const clean = await toCleanResponse(response);
                const cache = await caches.open(SHELL_CACHE);
                await cache.put(APP_SHELL_URL, clean.clone());
                return clean;
            }
            return response;
        });

    // 防止 timeout 赢了之后网络请求的异常变成未处理的 rejection，同时让缓存更新跑完。
    event.waitUntil(networkPromise.catch(() => undefined));

    const timeoutPromise = new Promise((resolve) => {
        setTimeout(resolve, NAVIGATION_TIMEOUT_MS, null);
    });

    try {
        const winner = await Promise.race([networkPromise, timeoutPromise]);
        if (winner && winner.status < 500) {
            return winner;
        }
    } catch {
        // 断网：直接落到缓存壳页面。
    }

    const cached = await matchShell();
    if (cached) return cached;

    // 没有缓存（首次访问就断网），只能继续等网络。
    return networkPromise;
}

async function cacheFirst(request, cacheName, maxEntries) {
    const url = new URL(request.url);
    const path = url.pathname;
    const asset = url.origin === self.location.origin && path.startsWith('/assets/');
    if (asset) {
        for (const name of [SHELL_CACHE, cacheName]) {
            const store = await caches.open(name);
            const hit = await store.match(request, MATCH_OPTIONS);
            if (!hit) continue;
            if (hit.ok && validAsset(path, hit)) return hit;
            await store.delete(request, MATCH_OPTIONS);
        }
    } else {
        const cached = await caches.match(request, MATCH_OPTIONS);
        if (cached) return cached;
    }

    const response = asset ? await fetchAsset(request, path) : await fetch(request);
    if ((response.ok || response.type === 'opaque') && validAsset(path, response)) {
        const cache = await caches.open(cacheName);
        await cache.put(request, response.clone());
        if (maxEntries) void trimCache(cacheName, maxEntries);
    }
    return response;
}

async function staleWhileRevalidate(event, cacheName, maxEntries) {
    const { request } = event;
    const cache = await caches.open(cacheName);
    const cached = await cache.match(request, MATCH_OPTIONS);

    const networkPromise = fetch(request).then(async (response) => {
        if (response.ok || response.type === 'opaque') {
            await cache.put(request, response.clone());
            if (maxEntries) void trimCache(cacheName, maxEntries);
        }
        return response;
    });

    if (cached) {
        event.waitUntil(networkPromise.catch(() => undefined));
        return cached;
    }

    return networkPromise;
}

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    const isSameOrigin = url.origin === self.location.origin;

    if (isSameOrigin) {
        // API、Firebase 反代以及 SW 自身一律直连网络，不做缓存。
        if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/__/') || url.pathname === '/sw.js') {
            return;
        }

        if (request.mode === 'navigate') {
            event.respondWith(handleNavigation(event));
            return;
        }

        // 带 hash 的构建产物永不变化：缓存优先。
        if (url.pathname.startsWith('/assets/')) {
            event.respondWith(cacheFirst(request, RUNTIME_CACHE, MAX_RUNTIME_ENTRIES));
            return;
        }

        event.respondWith(staleWhileRevalidate(event, RUNTIME_CACHE, MAX_RUNTIME_ENTRIES));
        return;
    }

    if (FONT_HOSTS.has(url.hostname)) {
        event.respondWith(
            url.hostname === 'fonts.gstatic.com'
                ? cacheFirst(request, FONT_CACHE)
                : staleWhileRevalidate(event, FONT_CACHE)
        );
        return;
    }

    // 灵感卡片里的图片（R2 等外链）：缓存优先，断网时已看过的图片仍能显示。
    if (request.destination === 'image' && url.protocol === 'https:') {
        event.respondWith(cacheFirst(request, IMAGE_CACHE, MAX_IMAGE_ENTRIES));
    }
});
