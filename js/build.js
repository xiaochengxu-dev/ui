/* ==========================================================================
 * XUI Build Identity & Auto-Refresh（可选模块）
 *
 * 解决的问题：纯静态站没有文件名哈希，发布后用户手上的页面还是旧的那份，
 * 不手动 F5 就永远看不到新样式。这里给页面一个「构建号」，再轮询发布端的
 * build.json，发现发布端换了版本就自动刷新。
 *
 * 构建号口径（与发布脚本写 build.json、tools/deploy/deploy.sh 注入页面同一套）：
 *     buildId = <commitShort>@<builtAt>
 * 例如 "cece290@2026-12-01T03:30:00Z"。
 * 端点 schema 与工作区其它站点一致（唯一真源是 build.json 本身）：
 *     { buildId, commit(40 位), commitShort(7 位), builtAt(UTC ISO8601), repo }
 *
 * 路径：源文件里保持相对路径字面量 "../build.json"（/showcase/ → /build.json）。
 * 线上是根路径站点，发布脚本（webhook/projects/lib/build-ui.py）会把这段字面量
 * 替换成 "/build.json" —— 改这一行时别改成绝对路径，否则替换步骤会静默失效。
 * 本地 `npm run serve` 走 dev-<hash>（按 css/js/locales/tokens/showcase 的 mtime 派生），
 * 所以改一行样式，页面也会自己刷新 —— 本地调试不需要手点刷新。
 *
 * 安全阀（宁可晚刷新，不可刷新风暴）：
 *   - 只在「页面内嵌的 id ≠ 发布端 id」时刷新；刷新后的新页面应当自带新 id；
 *   - 同一个 id 60s 内只允许触发一次刷新，注入/CDN 出问题时不会把浏览器刷成风车；
 *   - 页面不可见、离线时不轮询；重新可见、恢复网络时立刻补一次检查；
 *   - file:// 打开（没有 fetch）时整体静默禁用，不影响离线使用；
 *   - 没有构建号（内联 "dev"）时退化成「基线比对」：只认打开页面之后发生的变化；
 *   - 端点不可用（本地服务是旧版本、nginx 还没配上、网关 502）时退避：
 *     连续失败 3 次把间隔抬到 30s，恢复成功后立刻回到正常节奏 ——
 *     本地 3s 的轮询在端点缺失时只会把 devtools 刷成 404 雨。
 *   - 单次请求 8s 超时（AbortController）：fetch 在坏路径上会挂很久，而轮询是
 *     「等本次结束才排下一次」，没有超时就会静默停摆。
 * ========================================================================== */
(function (root) {
  "use strict";

  var XUI = (root.XUI = root.XUI || {});
  if (XUI.build) return;

  var META_SELECTOR = 'meta[name="build-id"]';
  var INFO_URL = "../build.json"; /* /showcase/ → /build.json，跟着站点根走 */
  var DEFAULT_INTERVAL = 30000;
  var DEV_INTERVAL = 3000;
  var RELOAD_MARK_KEY = "xui.build.reload.v1";
  var RELOAD_COOLDOWN = 60000;
  var FAILURE_BACKOFF_AFTER = 3;
  var FAILURE_INTERVAL = 30000;
  var FETCH_TIMEOUT = 8000;

  /* ---------- 页面自带的构建号 ---------- */
  function readEmbedded() {
    var meta = document.querySelector(META_SELECTOR);
    var value = meta ? (meta.getAttribute("content") || "") : "";
    return value.trim();
  }

  var embedded = readEmbedded();
  var isDev = !embedded || embedded.indexOf("dev") === 0;

  var state = {
    started: false,
    stopped: false,
    timer: null,
    info: null,
    baseline: null,
    lastReloadId: "",
    lastReloadAt: 0,
    failures: 0
  };

  function shortId(id) {
    if (!id) return "dev";
    var at = id.indexOf("@");
    return at > 0 ? id.slice(0, at) : id;
  }

  function idOf(info) {
    if (!info) return "";
    /* 只认 buildId：发布端（webhook / tools/deploy-xiaozhai.ps1 / 本地 serve.mjs）
       都写这一个字段，不再有 id / build 两套并存的读法。 */
    return typeof info.buildId === "string" ? info.buildId : "";
  }

  function fetchInfo() {
    if (typeof fetch !== "function") return Promise.reject(new Error("no fetch"));
    var url = INFO_URL + (INFO_URL.indexOf("?") < 0 ? "?" : "&") + "cb=" + Date.now();

    /* 超时是刚需：tick() 是「等本次 check 结束才排下一次」，fetch 在坏路径上
       可以挂几十秒到几分钟，不设上限就等于轮询停摆、自动刷新静默失效。 */
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var opts = { cache: "no-store", credentials: "same-origin" };
    if (controller) opts.signal = controller.signal;
    var timer = controller
      ? setTimeout(function () { controller.abort(); }, FETCH_TIMEOUT)
      : null;
    function done(value) {
      if (timer) { clearTimeout(timer); timer = null; }
      return value;
    }

    return fetch(url, opts).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    }).then(done, function (err) { done(null); throw err; });
  }

  /* ---------- 刷新节流 ---------- */
  function reloadMarked(target) {
    try {
      var raw = root.sessionStorage.getItem(RELOAD_MARK_KEY);
      var mark = raw ? JSON.parse(raw) : null;
      return !!mark && mark.id === target && (Date.now() - mark.t) < RELOAD_COOLDOWN;
    } catch (e) {
      return false;
    }
  }

  function reload(target) {
    try {
      root.sessionStorage.setItem(RELOAD_MARK_KEY, JSON.stringify({ id: target, t: Date.now() }));
    } catch (e) { /* storage disabled */ }
    state.lastReloadId = target;
    state.lastReloadAt = Date.now();
    var go = function () { root.location.reload(); };
    if (typeof root.requestAnimationFrame === "function") root.requestAnimationFrame(go);
    else go();
  }

  function notify(target) {
    var message = XUI.i18n && XUI.i18n.t
      ? XUI.i18n.t("xui.build.new", { id: shortId(target) })
      : "New build " + shortId(target) + " — refreshing…";
    if (XUI.ui && XUI.ui.toast) {
      try {
        XUI.ui.toast(message, { type: "info", duration: 3000 });
      } catch (e) { /* toast 不该影响刷新 */ }
    }
  }

  function clearTimer() {
    if (state.timer) {
      clearTimeout(state.timer);
      state.timer = null;
    }
  }

  function fire(target, delay) {
    if (state.stopped) return;
    if (state.lastReloadId === target && (Date.now() - state.lastReloadAt) < RELOAD_COOLDOWN) return;
    if (reloadMarked(target)) {
      /* 刚为这个版本刷新过，页面却还带着旧 id（注入没落地 / CDN 还缓存着旧 HTML）：
         停手，别把浏览器刷成风车。 */
      state.stopped = true;
      clearTimer();
      if (root.console && root.console.warn) {
        root.console.warn("[XUI.build] 页面构建号没有随刷新更新，已停止自动刷新：", target);
      }
      return;
    }
    state.stopped = true;
    clearTimer();
    notify(target);
    setTimeout(function () {
      reload(target);
    }, delay == null ? 1200 : Number(delay));
  }

  /* ---------- 检查一次 ---------- */
  function check() {
    if (state.stopped || document.hidden) return Promise.resolve(null);
    if (root.navigator && root.navigator.onLine === false) return Promise.resolve(null);

    return fetchInfo().then(function (info) {
      state.failures = 0;
      state.info = info;
      var next = idOf(info);
      if (!next) return null;

      if (state.opt && typeof state.opt.onInfo === "function") {
        try { state.opt.onInfo(info, next); } catch (e) { /* isolate */ }
      }

      if (isDev) {
        /* 内联 "dev"：没有可信的页面构建号，只能拿首次看到的值当基线 */
        if (!state.baseline) state.baseline = next;
        else if (state.baseline !== next) fire(next, state.delay);
      } else if (next !== embedded) {
        fire(next, state.delay);
      }
      return next;
    }).catch(function () {
      /* 网络抖动、404、file:// —— 都不该让页面报错，但连续失败要退避 */
      state.failures += 1;
      return null;
    });
  }

  /* ---------- 定时器 / 事件 ---------- */
  function delayAfter(interval) {
    return state.failures >= FAILURE_BACKOFF_AFTER ? Math.max(interval, FAILURE_INTERVAL) : interval;
  }

  function tick(interval) {
    state.timer = null;
    check().then(function () {
      if (state.stopped || state.timer) return;
      state.timer = setTimeout(function () { tick(interval); }, delayAfter(interval));
    });
  }

  function onVisible() {
    if (!state.stopped && document.visibilityState === "visible") check();
  }

  function onOnline() {
    if (!state.stopped) check();
  }

  function stop() {
    state.stopped = true;
    clearTimer();
    document.removeEventListener("visibilitychange", onVisible);
    root.removeEventListener("online", onOnline);
    return api;
  }

  function watch(opts) {
    var o = opts || {};
    if (o.enabled === false) return stop();
    if (state.started) return api;

    var proto = (root.location && root.location.protocol) || "";
    var offline = !/^https?:$/.test(proto);
    if (offline || typeof fetch !== "function") {
      /* file:// 打开或老浏览器：没有端点可问，安静地不干活 */
      state.stopped = true;
      return api;
    }

    state.started = true;
    state.opt = o;
    state.delay = o.delay == null ? 1200 : Number(o.delay);

    var interval = Number(o.interval) || (isDev ? DEV_INTERVAL : DEFAULT_INTERVAL);
    document.addEventListener("visibilitychange", onVisible);
    root.addEventListener("online", onOnline);

    /* 首检错开 2–4s：同一时刻打开的多个标签页不要砸在同一个瞬间 */
    state.timer = setTimeout(function () { tick(interval); }, 2000 + Math.floor(Math.random() * 2000));
    return api;
  }

  function info() {
    return state.info;
  }

  var api = {
    id: embedded,
    label: shortId(embedded),
    isDev: isDev,
    watch: watch,
    check: check,
    stop: stop,
    reload: function () { reload(embedded); },
    info: info
  };

  XUI.build = api;
})(typeof window !== "undefined" ? window : globalThis);
