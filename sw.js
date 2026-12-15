/* 小鸟贴吧 PWA Service Worker
 * 原则：只缓存同源静态外壳（页面/图标/update.json），离线可打开缓存页面。
 * 绝不缓存跨源的 Supabase API / Storage 媒体，避免缓存加密内容与多耗流量。
 */
const CACHE = 'birdforum-shell-v4';
const SHELL = ['./heyhey.html', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {})
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 跨源请求完全不接管

  const path = url.pathname;
  // 更新清单：网络优先，保证版本号即时；失败回缓存。
  // 页面请求带时间戳参数（update.json?t=...），缓存键统一去掉查询串，避免每次请求都新增一条缓存
  if (path.endsWith('/update.json')) {
    const key = new URL(req.url);
    key.search = '';
    const cacheKey = key.href;
    e.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(cacheKey, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match(cacheKey))
    );
    return;
  }
  // 静态外壳：stale-while-revalidate
  if (SHELL.some(p => path === new URL(p, self.location.href).pathname)) {
    e.respondWith(
      caches.match(req).then(hit => {
        const net = fetch(req).then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put(req, copy));
          }
          return res;
        }).catch(() => hit);
        return hit || net;
      })
    );
    return;
  }
  // 其余同源请求：直接网络，不缓存
});
