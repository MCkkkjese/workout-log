// 秒開：網頁本身一律先用手機裡存的版本（cache-first），不等網路。
// 有沒有新版由頁面自己檢查 version.json，使用者同意後頁面會用 {cache:'no-store'} 下載新版、寫進同一個快取再重新整理。
// 只處理本站的檔案；Apps Script API 與 version.json 不經過快取。
//
// 快取名稱要和 index.html 的 SHELL_CACHE 一致；檔案清單要和 SHELL_FILES 一致。
// v2（2026-12-01）：舊版會把「下載新版」的請求也用快取回應，導致永遠更新不了。
// 換新名稱後，啟用時會刪掉舊快取，手機下次打開就會從網路拿到最新版。
var CACHE = 'gym-shell-v2';
// v3.0：Firebase 程式庫（固定版本號，內容不會變）另外存一份，沒網路也能打開
var LIB = 'gym-lib-v1';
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
    return Promise.all(keys.filter(function (k) { return k !== CACHE && k !== LIB; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin === 'https://www.gstatic.com' && url.pathname.indexOf('/firebasejs/') === 0) {
    e.respondWith(caches.open(LIB).then(function (c) {
      return c.match(req).then(function (hit) {
        return hit || fetch(req).then(function (res) { if (res && res.ok) c.put(req, res.clone()); return res; });
      });
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;
  // Google 登入用的頁面（vercel.json 轉給 Firebase）：不能用快取的 index.html 回應
  if (url.pathname.indexOf('/__/') === 0) return;
  if (url.pathname.endsWith('version.json') || url.pathname.endsWith('sw.js')) return;
  // 頁面在「更新到新版」時用 no-store 下載：一定要走網路，不能回快取
  if (req.mode !== 'navigate' && (req.cache === 'no-store' || req.cache === 'reload')) return;
  var key = req.mode === 'navigate' ? 'index.html' : req;
  e.respondWith(
    caches.open(CACHE).then(function (c) {
      return c.match(key, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        // 快取沒有（第一次或剛換快取名稱）才走網路，順便存起來
        return fetch(req.mode === 'navigate' ? new Request('index.html', { cache: 'no-store' }) : req).then(function (res) {
          if (res && res.ok) c.put(key, res.clone());
          return res;
        });
      });
    })
  );
});

// ---------- 推播通知（v2.4）----------
// Firebase 送來的推播自己顯示（不載入 Firebase SDK，也確保每則都一定會跳出來——iPhone 規定收到推播一定要顯示）
self.addEventListener('push', function (e) {
  var p = {};
  try { p = e.data ? e.data.json() : {}; } catch (x) { p = { notification: { body: e.data ? e.data.text() : '' } }; }
  var n = p.notification || {}, d = p.data || {};
  var link = d.link || (p.fcmOptions && p.fcmOptions.link) || './';
  e.waitUntil(self.registration.showNotification(n.title || d.title || '重訓紀錄', {
    body: n.body || d.body || '',
    icon: n.icon || 'icon-192.png',
    tag: n.tag || d.tag || 'gym',
    data: { link: link, go: d.go || '' }
  }));
});
// 點通知：App 開著就切回去並跳到對應頁面，沒開就打開
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var info = e.notification.data || {}, link = info.link || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if ('focus' in c) { c.postMessage({ go: info.go || '' }); return c.focus(); }
    }
    return self.clients.openWindow(link);
  }));
});
