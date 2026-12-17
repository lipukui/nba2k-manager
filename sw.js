/* 2K 赛事经理 · Service Worker（v9）
 * 数据接口：网络优先 + 缓存兜底（数据要新鲜，不做先旧后新）。
 * 页面壳：网络优先；1.2 秒内网络没回来且有缓存时，先用缓存顶上（后台继续更新）。
 */
var CACHE = 'kj2k-shell-v11';
var DATA_CACHE = 'kj2k-data-v4';
var SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(SHELL).catch(function () {});
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== CACHE && k !== DATA_CACHE) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isData(url) {
  return /(espn\.com|gitee\.com|nbatoday\.cn|corx\.envx\.cn|envx\.cn|sina\.com\.cn|proxy\.cors\.dev)/i.test(url);
}
function norm(u) {
  return u.split('#')[0]
    .replace(/([?&])_t=\d+/g, '')
    .replace(/([?&])_=\d+/g, '')
    .replace(/([?&])_r=\d+/g, '');
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = req.url;

  if (isData(url)) {
    var key = norm(url);
    e.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          try {
            caches.open(DATA_CACHE).then(function (c) { c.put(key, res.clone()); });
          } catch (err) {}
        }
        return res;
      }).catch(function () {
        return caches.open(DATA_CACHE).then(function (c) {
          return c.match(key).then(function (hit) { return hit || Response.error(); });
        });
      })
    );
    return;
  }

  if (url.indexOf(self.location.origin) === 0) {
    if (req.mode === 'navigate') {
      e.respondWith((function () {
        var net = fetch(req).then(function (res) {
          if (res && res.ok) {
            try {
              var copy = res.clone();
              caches.open(CACHE).then(function (c) { c.put(req, copy); });
            } catch (err) {}
          }
          return res;
        }).catch(function () { return null; });
        return caches.match(req).catch(function () { return null; }).then(function (hit) {
          return hit || caches.match('./index.html');
        }).then(function (cached) {
          if (!cached) return net.then(function (r) { return r || Response.error(); });
          return Promise.race([
            net.then(function (r) { return r || cached; }),
            new Promise(function (resolve) { setTimeout(function () { resolve(cached); }, 500); })
          ]);
        });
      })());
      return;
    }
    e.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) { return hit || caches.match('./index.html'); });
      })
    );
  }
});
