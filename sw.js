// 秒開：網頁本身一律先用手機裡存的版本（cache-first），不等網路。
// 有沒有新版由頁面自己檢查 version.json，使用者同意後頁面會把新版檔案寫進同一個快取再重新整理。
// 只處理本站的檔案；Apps Script API 與 version.json 不經過快取。
var CACHE = 'gym-shell';
var SHELL = ['index.html', 'manifest.json', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', function (e) {
  // 第一次安裝才預先存；已經有快取就不動，避免偷偷換成新版
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.match('index.html').then(function (hit) {
      if (hit) return;
      return Promise.all(SHELL.map(function (u) {
        return fetch(u, { cache: 'no-store' }).then(function (res) { if (res.ok) return c.put(u, res); });
      }));
    });
  }).catch(function () {}));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('version.json') || url.pathname.endsWith('sw.js')) return;
  var key = req.mode === 'navigate' ? 'index.html' : req;
  e.respondWith(
    caches.open(CACHE).then(function (c) {
      return c.match(key, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        // 快取沒有（第一次）才走網路，順便存起來
        return fetch(req).then(function (res) {
          if (res && res.ok) c.put(key, res.clone());
          return res;
        });
      });
    })
  );
});
