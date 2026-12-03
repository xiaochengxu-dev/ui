/* ==========================================================================
 * Xiaochengxu Dev UI · Service Worker
 *
 * 职责只有一个：让「第二次打开」完全不回源，并且断网时还能看见东西。
 * 它**不负责**版本检测 —— 那是 js/build.js 轮询 /build.json 的活。
 *
 * 三条硬规矩（都是为了让自动刷新不被它拖后腿）：
 *   1. **导航永远 network-first**：HTML 每次打开都先问网络，新构建号立刻生效；
 *      只有断网/请求失败才回退到缓存副本。所以它绝不会把旧 HTML 塞回给用户。
 *   2. 「/build.json」永远直连：那是几百字节的构建号端点，被缓存住
 *      就等于自动刷新永久失效。
 *   3. **缓存名 = 构建号**：发布后 sw.js 里的 __BUILD_ID__ 会被注入新值，
 *      sw.js 内容变了 → 浏览器更新 SW → activate 时清掉上一版 cache，
 *      不会留下「新旧资源混着用」的中间态。
 *
 * 版本化口径：发布脚本给 css/js 引用追加 ?v=<build-id>，
 * 所以带 v 的资源 URL 本身不可变，cache-first 是安全的；v 对不上本次构建的
 * 请求（旧标签页还在用上一版）直接放行走网络，不污染新缓存。
 * ========================================================================== */
"use strict";

/* 全站统一的版本常量：行首、单独一行，发布时由 webhook/projects/lib/build-ui.py 注入。
   不要在这一行后面加注释——注入器与自校验都按整行匹配。 */
const VERSION = "__BUILD_ID__";
var CACHE_NAME = "xui-" + VERSION;
var BUILD_INFO_PATH = "/build.json";
var ASSET_RE = /\.(?:css|js|mjs|json|svg|png|ico|webmanifest|woff2)$/i;

/* ---------- 生命周期 ---------- */
self.addEventListener("install", function (event) {
  /* 不预缓存清单：资源 URL 带 ?v=<build-id>，运行时按需填充即可，
     少一份要跟发布脚本同步的清单，也就少一处会悄悄过期的东西。 */
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(
          keys.map(function (key) {
            /* 只清理本 SW 管的 xui-* 缓存，别动同域其它应用的 */
            if (key.indexOf("xui-") === 0 && key !== CACHE_NAME) return caches.delete(key);
          })
        );
      })
      .then(function () { return self.clients.claim(); })
  );
});

/* ---------- 工具 ---------- */
function cacheable(res) {
  return !!res && res.status === 200 && res.type === "basic";
}

function putInCache(request, response) {
  if (!cacheable(response)) return response;
  var copy = response.clone();
  caches.open(CACHE_NAME)
    .then(function (cache) { return cache.put(request, copy); })
    .catch(function () { /* 配额/隐私模式失败不影响本次响应 */ });
  return response;
}

function offlineFallback(request) {
  return caches.match(request).then(function (hit) {
    if (hit) return hit;
    /* 同一个 scope 下的其它页面（比如直接打开 /showcase/?theme=light）也能兜底 */
    return caches.match("./");
  }).then(function (hit) {
    return hit || Response.error();
  });
}

/* ---------- 拦截策略 ---------- */
self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") return;

  var url;
  try { url = new URL(request.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname === BUILD_INFO_PATH) return; /* 规矩 2：构建号永远直连 */

  /* 导航：network-first，失败才回缓存 */
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then(function (response) {
        return putInCache(request, response);
      }).catch(function () {
        return offlineFallback(request);
      })
    );
    return;
  }

  if (!ASSET_RE.test(url.pathname)) return; /* 其它一律直连，不插手 */

  /* 规矩 3 的落实：带宽版本号且不是本次构建 → 放行走网络（旧标签页），不写进新缓存 */
  var version = url.searchParams.get("v");
  if (version && version !== VERSION) return;

  /* 版本化静态资源：cache-first（URL 本身带版本，命中即可信） */
  event.respondWith(
    caches.match(request).then(function (hit) {
      if (hit) return hit;
      return fetch(request).then(function (response) {
        return putInCache(request, response);
      });
    })
  );
});
