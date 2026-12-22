/* =====================================================
 *  走势研习社 · Service Worker
 *
 *  策略：
 *   - mobile.html / 根路径  → network-first（保证能拿到最新数据，断网回退缓存）
 *   - 图标 / manifest       → cache-first（体积小、几乎不变）
 *   - 其余请求              → 不拦截，直接走网络
 *
 *  缓存版本由 tools/build_mobile.js 自动改写 SW_VERSION，
 *  每次重新打包后旧缓存会被清理。
 * ===================================================== */
const SW_VERSION = '7955490860';
const CACHE = 'lottery-lab-' + SW_VERSION;

const APP_SHELL = './mobile.html';
const PRECACHE = [
  './mobile.html',
  './manifest.webmanifest',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/maskable-192.png',
  './assets/icons/maskable-512.png',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/favicon.png',
];

/* ---------- 安装：预缓存外壳 ---------- */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

/* ---------- 激活：清理旧版本缓存 ---------- */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('lottery-lab-') && k !== CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

/* ---------- 取数 ---------- */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 不碰跨域请求

  const isAppPage =
    req.mode === 'navigate' ||
    url.pathname.endsWith('/mobile.html') ||
    url.pathname === '/' ||
    url.pathname.endsWith('/');

  /* --- 页面：network-first --- */
  if (isAppPage) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((hit) => hit || caches.match(APP_SHELL))
        )
    );
    return;
  }

  /* --- 静态资源：cache-first --- */
  const isStatic = /\.(png|svg|ico|webmanifest|json)$/i.test(url.pathname);
  if (isStatic) {
    event.respondWith(
      caches.match(req).then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  /* --- 其余：不拦截 --- */
});

/* ---------- 允许页面主动触发更新 ---------- */
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
