# 性能审计 · ui.xiaochengxu.dev（缓存 / 压缩 / HTTP3 / PWA）

> 采样时间：2026-12-01 · 采样点：本机（Windows）→ 公网 → 香港 190.92.241.251
> 这是一份工作笔记，不进发布白名单（`deploy.sh` 只打包 css/js/locales/tokens/showcase），不影响线上.
>
> **状态（2026-12-01 下午）：P0 / P1 / P2 / P3 全部实施并实测。逐项前后数据见
> [PERF-RESULTS.md](PERF-RESULTS.md)；HTTP/3 的落地与回滚见
> [deploy/hk/README.md](deploy/hk/README.md)（已在香港边缘 `nginx-edge` 启用，
> `Alt-Svc: h3=":443"; ma=3600`）。**

---

## 0. 一句话结论

链路和自动刷新链路是好的，**问题不在协议，在传输层三件事**：

1. 全站 `Cache-Control: no-cache` → 每次访问都要为 **20 个资源**各自回一趟源站；
2. **零压缩**：288 KB 明文下发，gzip 能到 72 KB、brotli 到 60 KB（省 75%–79%）；
3. **没有 HTTP/3，也没有 CDN 层**（Cloudflare 只做 DNS），并且每个请求都要多穿一次 HK→frp 隧道。

按收益排序：**压缩 ≈ 长缓存 > 干掉 @import 瀑布 > 主题闪烁 > Service Worker > HTTP/3**。
HTTP/3 在你这套链路上是最后一位，不是它导致"慢"。

---

## 1. 实测基线

### 1.1 链路事实（curl / openssl 实测）

> **2026-12-03 复核（本节以下三个数字已过期，按这里为准）**：
> 静态站已迁到香港本地服务（容器 `xiaochengxu-static` 挂 `/srv/sites/xiaochengxu`，
> 边缘 `proxy_pass 127.0.0.1:8082`），**「HK → frps → mf01」的隧道税对静态资源已不存在**——
> 隧道只剩 `webhook.xiaochengxu.dev`。在香港主机上实测：
> 容器直取 **0.3 ms**、公网 HTML（ALPN=h2）**23.6 ms**、单资源 **21–38 ms**、304 再验证 **15–22 ms**；
> `Alt-Svc: h3=":443"; ma=3600` 已宣告（HTTP/3 已启用）。
> 也就是说：现在 Slow 的原因是**客户端到香港的 RTT + 连接建立**，不是回源穿透。

| 项 | 实测值 | 说明 |
| --- | --- | --- |
| DNS | A → `190.92.241.251` | 权威 NS 是 Cloudflare，但记录**只有 DNS，没有橙云代理** |
| CDN | 无 | 响应头没有 `cf-ray` / `cf-cache-status` / `via` |
| TLS | TLSv1.3 · `TLS_AES_256_GCM_SHA384` | Let's Encrypt，HK 源站直接终结 |
| ALPN | **h2** | 浏览器走 HTTP/2（本机 curl 版没编 h2，所以 curl 里看到的是 HTTP/1.1） |
| Alt-Svc | ~~无~~ → **`h3=":443"; ma=3600`** | 2026-12-01 起边缘已宣告 QUIC，浏览器会尝试 HTTP/3 |
| 首字节 | HTML TTFB **211 ms**（DNS 95 + TCP 65 + TLS 104） | 40 KB HTML 只用了 28 ms 传完 → **延迟瓶颈，不是带宽** |
| 单资源 TTFB | ~~CSS/JS 110–190 ms~~ → **21–38 ms** | 静态文件在香港本地出；旧值来自「HK → frps → mf01」时代 |
| 304 再验证 | 正常工作（ETag + Last-Modified 都在） | ~~116–190 ms~~ → **15–22 ms** |

> 结论：`no-cache` 的代价曾经被隧道放大（19 次 304 = 19 次穿透）；迁移后一次 304 约 20 ms，
> 代价回到「一次 RTT 的零头」。**真正还贵的是首屏串行链与连接建立，不是 304 次数。**

### 1.2 页面载荷（实测文件大小 + Node zlib 实压）

| 资源 | 明文 | gzip -9 | brotli -11 |
| --- | ---: | ---: | ---: |
| showcase/index.html | 40 321 | 8 074 | 6 424 |
| xui.css + 6 个 @import | 83 033 | 17 273 | 14 321 |
| showcase.css | 7 663 | 2 140 | 1 741 |
| 7 个 JS（含 components.js 70 KB） | 156 162 | 33 730 | 27 394 |
| manifest.webmanifest | 893 | 483 | 379 |
| **合计** | **288 072 B ≈ 281 KB** | **71 700 B ≈ 70 KB** | **60 259 B ≈ 59 KB** |

- 压缩率：**gzip 省 75.1% / brotli 省 79.1%**。
- brotli 比 gzip 只再多省 ~11 KB（不是 4 倍收益里的大头）→ **先开 gzip 就够，brotli 是锦上添花**。
- 线上实测：对 `/showcase/`、`/css/*`、`/js/*` 带 `Accept-Encoding: gzip, deflate, br` 请求，**全部返回无 `Content-Encoding`** → 端到端（HK + mf01）压缩都是关的。
- 没有字体、没有 CSS `url()` 外链图片 → 除了上表没有隐藏请求。

### 1.3 请求清单

`1 HTML + 8 CSS（xui.css + 6 @import + showcase.css）+ 7 JS + 1 manifest + favicon.svg = 18 个`
（`favicon.ico` 15 KB / `apple-touch-icon.png` 只有少数客户端会顺带取）

一次冷访问：**18–20 个请求 / 288 KB 明文 / 2 个串行 RTT（@import 瀑布）**。
一次重复访问：**18–20 个条件请求（304）/ 0 字节 / 1–2 个 RTT**。

---

## 2. 缓存问题（第一优先）

### 2.1 现状

`deploy/xiaozhai/90-ui.conf:21`

```nginx
add_header Cache-Control "no-cache" always;
```

这条在 server 层，**对所有响应生效**：包括 `icon-*.png`、`favicon.*`、`og.png`、`apple-touch-icon.png` 这些**永远不变**的文件。

### 2.2 为什么"感觉慢"

- 每次进入页面：浏览器对 18–20 个 URL 逐个 `If-None-Match`（迁移后每个约 **15–22 ms**，且静态文件在香港本地；旧值 ~110–190 ms 来自经 mf01 的时代）。h2 复用了连接，代价主要是校验次数而不是字节。
- 即使全部命中 304，也要等一整轮 RTT + 源站处理才能首绘。
- 最讽刺的一点：**图标和 og.png 这类"一辈子不变"的字节，也在跟着每次访问排队回源**（og.png 还有 91 KB，链接预览爬虫每次都全量拉）。

### 2.3 为什么不能直接改长缓存

因为文件名没有内容哈希（README 里已经写明这个取舍）。直接给 `.css` 设一年缓存 = 发布后用户永远拿旧样式。

### 2.4 建议（最小改动、不动文件名）

> **2026-12-03 落地状态**：`?v=` 版本化 + immutable 已上线；但 **HTML 最终没有停在 `no-cache`**，
> 全站统一改成 `max-age=0, stale-while-revalidate=86400`（口径见 `www/AGENTS.md` 与
> `.github/docs/webapp-spec.md` 的 `WEB-11`）：迁移到香港本地服务后一次 304 约 20ms，
> 而 SWR 让「有缓存时首屏零等待」，新鲜度交给 `/build.json` 探针。

**静态资源用 `?v=<build-id>` 版本化 + immutable，HTML 保持 no-cache。**

- `build-id` 已经有了（`<commit>@<builtAt>`），`deploy.sh` 已经在注入页面。
- 只需：部署时给 `index.html` 里的 css/js 引用追加 `?v=${BUILD_ID}`，然后按"URL 里有没有 `v=`"决定缓存头。

`tools/deploy/deploy.sh`（在 BUILD_ID 计算之后、`SWAPPED=1` 之前）：

```bash
# 静态资源引用版本化：css/js 带上本次 build-id，让浏览器敢长缓存
if [ -f "$PAGE_FILE" ]; then
  sed -E -i "s|((src|href)=\"([./]*)(css|js)/[^\"]+\.(css|js))\"|\1?v=${BUILD_ID}\"|g" "$PAGE_FILE"
  info "静态资源已版本化：?v=${BUILD_ID}"
fi
```

`deploy/xiaozhai/90-ui.conf`（conf.d 在 http 上下文里，`map` 可以放文件顶部）：

```nginx
# 带 ?v= 的资源才发长缓存；不带版本号的（外部项目直接引 css/xui.css）仍然 no-cache
map $args $xui_asset_cache {
    default     "no-cache";
    "~*(^|&)v=" "public, max-age=31536000, immutable";
}

server {
    # ...
    location ~* \.(css|js)$ {
        add_header Cache-Control $xui_asset_cache always;
    }

    # 图标族 / 分享卡：文件名不变但内容也基本不变，直接长缓存
    location ~* /showcase/(favicon\.(svg|ico)|apple-touch-icon\.png|icon-(192|512|maskable-512)\.png|og\.png)$ {
        add_header Cache-Control "public, max-age=604800" always;
    }
}
```

**收益**

| 场景 | 现在 | 改后 |
| --- | --- | --- |
| 冷访问 | 20 请求 / 288 KB | 20 请求 / 70 KB（开了压缩） |
| 重复访问 | 20 个 304 / 每请求 ~~110–190 ms~~ → **15–22 ms**（迁移后）| **1 个 304（HTML）** / 其余走磁盘缓存 |
| 发布后用旧标签页 | 全部重拉（可能新旧混用） | 旧 `?v=` 命中缓存，**要么全旧、要么全新**，不会混搭 |

**顺手要改的门禁**（否则 CI 会红）：

- `scripts/ci-check.mjs` 第 4 段 vhost 约定：加"存在 `map $args $xui_asset_cache` 且 css/js 用 `$xui_asset_cache`"、"HTML 仍然 no-cache"两条断言；
- 第 8 段自动刷新链路：加"`deploy.sh` 里出现 `?v=${BUILD_ID}`"；
- `tools/deploy/deploy.sh` 冒烟：加一条 `curl -sSI "$LOCAL_ORIGIN/css/xui.css?v=test"` 断言 `Cache-Control` 含 `immutable`，再加一条断言**不带 `?v=` 的仍然 `no-cache`**（防止外部引用被打进长缓存）。

### 2.5 `build.json` 轮询

`js/build.js`：30 s 一次、`no-store` + `cb=`。单次 381 B，开销可忽略，但**每 30 s 一条穿透到 mf01 的请求**，多开 5 个标签页就是 10 次/分钟。

- 不是必须改；要省就把 `DEFAULT_INTERVAL` 提到 60 s，或只在 `visibilitychange` + `focus` 时查（改完刷新延迟从 ≤30 s 变 ≤60 s）。
- 真正的 bug（顺手修）：`fetchInfo()` **没有超时**。连接卡住时 `fetch` 可能挂几十秒到几分钟，`tick()` 是"等 check 完成才排下一次"，于是轮询直接停摆，自动刷新静默失效。加 `signal: AbortSignal.timeout(8000)`（带降级）。

---

## 3. 静态压缩（和缓存同级的收益，改动更小）

### 3.1 现状

端到端压缩都是关的。校验方式：

```powershell
curl.exe -sS -o NUL -D - -H "Accept-Encoding: gzip, deflate, br" https://ui.xiaochengxu.dev/showcase/
# 期望出现 Content-Encoding，实际没有 → 明文 288 KB 全量下发
```

### 3.2 压在哪一层（有个坑）

链路是 `浏览器 →(TLS 终结) HK nginx → proxy_pass → frps → mf01 nginx`。

- **本仓可控的只有 mf01 的 vhost**（`deploy/xiaozhai/90-ui.conf`）。
- HK 的 nginx 配置不在本仓，而且它现在**没开 gzip** → 它不会解压/改写上游响应，`Content-Encoding` 会原样透传。
- 所以：**在 mf01 的 vhost 上开 gzip 就能生效**，不需要动 HK。这也是最省事、可写进门禁、可回滚的位置。

### 3.3 改法（本仓一行块）

```nginx
server {
    # ... 现有内容

    gzip              on;
    gzip_vary         on;      # 必须：否则 CDN / 代理可能把压缩版发给不支持 gzip 的客户端
    gzip_comp_level   6;       # 静态资源 6 已经贴着收益拐点，9 只多 CPU
    gzip_min_length   256;
    gzip_proxied      any;     # 请求经过 HK 代理，避免被这条挡掉
    gzip_types        text/css text/javascript application/javascript
                      application/json application/manifest+json
                      image/svg+xml text/xml;
}
```

注意事项：

1. **别在 `types { }` 里写**（`ci-check.mjs` 有反向门禁，`types` 会整块替换全局 MIME 表 —— 这个坑已经踩过并写进注释了）。
2. **`gzip_types` 必须显式列**：nginx 默认只压 `text/html`，`.css/.js` 不加就是明文。
3. **两处只能开一处**：如果哪天 HK 也开了 gzip，就得给 HK 加 `proxy_set_header Accept-Encoding ""`（由 HK 统一压），否则可能双压。现在 HK 没开，不存在冲突。
4. **想要 brotli**：官方 nginx 镜像不带 `ngx_brotli`。两条路：
   - 换 openresty 镜像（自带 brotli）→ 再多省 ~11 KB（70 → 59 KB），性价比一般；
   - 或者部署时预压 `.br`（`deploy.sh` 里 `brotli -q 11 -k`）+ `brotli_static on`，但前提是装模块。
   
   **建议先只上 gzip**：75% 的收益已经拿到了，剩下的 4 个百分点不值得换镜像。

### 3.4 顺带：`Content-Type` 缺 charset

线上是 `Content-Type: text/html` / `text/css` / `application/javascript`，**没有 `; charset=utf-8`**。现在靠 `index.html` 第一行的 `<meta charset>` 兜住，能正常工作，但属于"靠运气"：一旦 `<head>` 前 1024 字节内出现别的字节、或者资源被外部项目直接引，就会出现编码猜错。

```nginx
charset utf-8;          # server 层加，nginx 会给 text/* 补 charset 并改写头
charset_types text/css application/javascript application/json application/manifest+json;
```

---

## 4. HTTP/3

### 4.1 现状（结论：**完全没有，而且不是它导致慢**）

| 检查 | 结果 |
| --- | --- |
| 响应头 `Alt-Svc` | ~~无~~ → **已宣告 `h3=":443"`**（2026-12-03 复核，HTTP/3 已启用） |
| DNS | Cloudflare 权威，但记录是 **DNS only**（无 `cf-ray`）→ 没有边缘层 |
| 源站 | HK nginx 1.30.7，`openssl s_client -alpn` 只协商出 `h2` |
| 端口 | 没有 UDP 443 的 QUIC 监听 |

所以"HTTP/3 问题"的准确描述是：**h2 有了，h3 从来没开过**，而不是"h3 配错了"。

### 4.2 两条路

**A. 在 HK 源站上开 QUIC（推荐方向，不是当前的优先项）**

nginx 1.25.0+ 官方支持 HTTP/3，但**必须是编译时带 `--with-http_v3_module`** 的构建，且 TLS 库要支持 QUIC（OpenSSL 3.5.1+ / BoringSSL / QuicTLS）。先确认：

```bash
nginx -V 2>&1 | tr ' ' '\n' | grep -E 'http_v3|quic'
```

有 `http_v3` 才继续，然后：

```nginx
# 同时在 80/443 之外的 UDP 443 上监听（QUIC 自带重传，不需要 reuseport 之外的额外处理）
listen 443 quic reuseport;
listen 443 ssl;
http2 on;
add_header Alt-Svc 'h3=":443"; ma=86400' always;
```

外加：**防火墙上放 UDP 443**。注意 QUIC 在 HK 终结，frp 隧道不参与（隧道只影响 HK→mf01 那一跳），所以不会有"UDP 过不了 frp"的问题——这一点比直觉上简单。

**B. 让 Cloudflare 橙云代理**

免费拿到 H3 + Brotli + 边缘缓存，但代价：
- 多一跳，大陆/香港用户可能被调度到更远的 CF 边缘，**实测可能更慢**；
- 现在全站 `no-cache`，CF 什么都不会缓存 → 只赚到 Brotli 和 H3；
- 要重新设计缓存规则（`Cache Everything` + `Edge Cache TTL` 之类），比改源站复杂。

### 4.3 老实说

HTTP/3 主要治**丢包和移动网络**（0-RTT 握手、没有 TCP 队头阻塞）。在桌面有线 + 已经 h2 的场景，收益是个位数百分比。你这 288 KB 明文 + 20 次穿透，修完压缩和缓存之后，H3 的边际收益会被进一步稀释。**排在 P3**。

---

## 5. PWA / 自动刷新

### 5.1 事实澄清

仓库里**没有 service worker**（全仓 `grep serviceWorker` 零命中，没有 `sw.js`）。

所以现状是：

- `manifest.webmanifest` 只提供"可安装 + standalone + 图标"；
- 自动刷新**完全靠 `js/build.js` 轮询 `/build.json`**，跟 PWA 没关系；
- 按 [Web Almanac 2025](https://almanac.httparchive.org/en/2025/pwa)，Chrome/Edge 现在只要求 manifest 就给安装提示（SW 已不再是安装前置），所以"能装"没问题；
- 但**PWA 的加速能力（预缓存 / 离线 / 二次访问零请求）一点没用上**。

**好消息**：没有 SW 就没有"SW 缓存和发布打架"的经典故障。`no-cache` + SW 是最容易互相咬的组合，你现在还没踩进去。

### 5.2 自动刷新链路本身是健康的

我逐条看过 `js/build.js`：

- ✅ 只在"页面 id ≠ 端点 id"时刷新；刷新后新页面自带新 id；
- ✅ 同一个 id 60 s 内只刷一次；`sessionStorage` 标记防刷成风车；
- ✅ 页面隐藏 / 离线不轮询，恢复时补一次；
- ✅ 端点失败 3 次后间隔抬到 30 s（这条是 `f08c607` 修的，很对）；
- ✅ `deploy.sh` 会断言"线上页面 buildId == `build.json` 的 buildId"，注入没落地就整体回滚；
- ⚠️ 没有 `fetch` 超时（见 2.5）；
- ⚠️ 发现新版本后 1.2 s 强制 `location.reload()`——用户正在填输入框/演示中的状态会丢。可以改成顶部提示条 + "立即更新"按钮，或者检测到表单有 focus 时不自动刷。

### 5.3 想真吃 PWA 的收益（P2，要设计）

加一个 `sw.js`，**缓存名 = build-id**：

```js
const CACHE = `xui-${self.__BUILD_ID__}`;   // 部署时注入，和 build.json 的 buildId 同源
// 导航请求：network-first（保证 build-id 立刻生效，绝不发旧 HTML）
// css/js/icon：cache-first（同一 build-id 内这些文件不会变）
// activate：清掉非当前 build-id 的 cache
```

配合 `skipWaiting` + `clients.claim` + `controllerchange` 时刷新，就能做到：
**二次访问 ≈ 0 请求、可离线、发布后仍然是"最多一个轮询周期"就换新**。

注意这条必须和 `?v=` 版本化**二选一或协同**，否则两套失效机制会互相打架。

---

## 6. 首屏 / 感知性能（便宜且见效快）

### 6.1 干掉 `@import` 瀑布（省 1 个串行 RTT；迁移后约 20–40 ms，旧链路下才是 110–190 ms）

`css/xui.css` 是 445 B 的壳，里面 6 条 `@import`：

```
HTML → xui.css（1 RTT，211→350 ms）→ 6 个 import（再 1 RTT，→ ~450 ms）→ 才开始首绘
```

浏览器必须**先拿到 xui.css 并解析**，才能发现那 6 个 import。等于**两轮串行回源**。

修法：`showcase/index.html` 直接把 6 个文件写成 `<link>`（`xui.css` 对外仍然是一站式入口，不动）：

```html
<link rel="stylesheet" href="../css/tokens.css">
<link rel="stylesheet" href="../css/reset.css">
<link rel="stylesheet" href="../css/motion.css">
<link rel="stylesheet" href="../css/layout.css">
<link rel="stylesheet" href="../css/components.css">
<link rel="stylesheet" href="../css/responsive.css">
<link rel="stylesheet" href="./showcase.css">
```

零风险（层叠顺序完全一致），首绘提前一整个 RTT。顺手：这 8 个 `<link>` 也是 `?v=` 版本化的对象。

### 6.2 主题闪烁（FOUC）：浅色用户会先看到一帧深色

- `tokens.css` 的 `:root` 默认是**深色**；
- `<html>` 上没有 `data-theme` / `data-skin` / `data-density`；
- `XUI.init()` 在 `showcase.js:196` 才执行（body 末尾、7 个同步脚本之后）→ 才从 `localStorage` 读偏好并写入 `<html>`。

所以存了 light / 自定义主色 / compact 的用户，**首帧是深色默认皮肤，然后"啪"地跳一下**。这就是典型的"感觉慢/闪"。

口径已经对齐 `theme.js` 的实现（`STORAGE_KEY = "xui.prefs.v1"`，`savePersisted` 存 `{mode,skin,customAccent,density,motion}`；`applyDOM` 遇到 `skin==="amber"` / `density==="default"` 是**删属性**而不是设值；`mode==="system"` 要按 `prefers-color-scheme` 解析；URL 深链参数优先级高于 localStorage）。在 `<head>` 里内联、抢在首帧之前：

```html
<script>
(function(){try{
  var h=document.documentElement, q=new URLSearchParams(location.search);
  var p={}; try{p=JSON.parse(localStorage.getItem("xui.prefs.v1")||"{}")||{};}catch(e){}
  var mode=q.get("theme")||p.mode||"dark";
  var light=mode==="light"||(mode==="system"&&matchMedia("(prefers-color-scheme: light)").matches);
  h.setAttribute("data-theme",light?"light":"dark");
  var skin=q.get("skin")||p.skin; if(skin&&skin!=="amber")h.setAttribute("data-skin",skin);
  var d=q.get("density")||p.density; if(d&&d!=="default")h.setAttribute("data-density",d);
  var m=q.get("motion")||p.motion; if(m&&m!=="full")h.setAttribute("data-motion",m);
  if(q.get("lang"))h.setAttribute("lang",q.get("lang"));
}catch(e){}})();
</script>
```

`theme.js` 的 `init()` 稍后会再 `applyDOM` 一次，覆盖同一组属性，无副作用。唯一例外：**自定义主色（`skin==="custom"`）** 需要 `deriveAccentPalette()` 现算色阶，内联脚本没法算，会留下一帧默认色。要么接受这一帧，要么在 `savePersisted()` 里把派生好的色阶一起存下来、内联脚本直接重放 `<style>`。

### 6.3 脚本加 `defer`

7 个 `<script src>` 在 body 末尾、都是同步的：不阻塞首绘，但会**阻塞 DOMContentLoaded 和可交互时间**（70 KB 的 components.js 要解析执行完才轮到下一个）。

```html
<script src="../js/theme.js" defer></script>
```

顺序不变（defer 保证按文档顺序执行），首屏骨架可以更早响应输入。唯一影响：`XUI.init()` 从"解析末尾"挪到"DOM 解析完后"，行为等价。

### 6.4 HTML 40 KB 里塞了 4 套完整场景

`showcase/index.html` 40 KB 把 IDE / NLE / IM / 网盘四套场景的 DOM 全量写在里面（只有一套可见）。压缩后 6.4 KB，就不值得为它做按需加载了。**压缩上线前别动这块**，收益极低、风险不小。

---

## 7. 其它观察到的小项

| 项 | 现状 | 建议 |
| --- | --- | --- |
| `Server: nginx/1.30.7` | 版本外泄 | `server_tokens off;`（安全，不影响性能） |
| HSTS | 无 | `add_header Strict-Transport-Security "max-age=31536000" always;`（省一次可能的 http 探测） |
| `X-Content-Type-Options` | 无 | `nosniff` |
| `locales/*.json` | 打包上线 2.2 KB，但页面**不 fetch**（i18n 词典内建在 `js/i18n.js`），只是外部项目的示例资源 | 保留，无害 |
| `og.png` 91 KB | 浏览器不加载，只有爬虫拉 | 长缓存 + 已经是 PNG，可考虑转 WebP/AVIF 但爬虫兼容性优先，别动 |
| `grep serviceWorker` | 零命中 | 见第 5 节 |
| 隧道税 ~60 ms/请求 | ~~HK → frps → mf01 每次多一跳~~ → **已不存在**：静态目录已直接放香港（`/srv/sites/xiaochengxu`），容器本地服务；隧道只剩 webhook | 无需再优化；剩余成本是「客户端 ↔ 香港」的 RTT 与连接建立 |

---

## 8. 优先级与预期收益

| 优先级 | 动作 | 预期 | 成本 |
| --- | --- | --- | --- |
| **P0-1** | mf01 vhost 开 `gzip`（+ `gzip_vary` / `gzip_types`） | 288 KB → **70 KB**，弱网首载直接砍 3/4 | 改 6 行，`nginx -t` 可验证 |
| **P0-2** | `?v=<build-id>` + `immutable` 长缓存，HTML 保持 no-cache | 重复访问 **20 个 304 → 1 个**；旧标签页不再新旧混搭 | 改 `deploy.sh` + vhost + 门禁 |
| **P1-1** | showcase 直链 8 个 CSS，删掉 `@import` 瀑布 | 首绘提前 **1 个 RTT（迁移后 20–40 ms；旧链路 110–190 ms）** | 改 7 行 HTML |
| **P1-2** | `<head>` 内联主题引导 | 消除浅色用户的深色闪帧 | 6 行内联 |
| **P1-3** | 脚本 `defer` + `fetch` 超时 + `charset` | 可交互更早；轮询不再可能挂死 | 小 |
| **P2** | Service Worker（build-id 做缓存名） | 二次访问 ≈ 0 请求 + 可离线 | 中，需和刷新链路协同 |
| **P3** | HTTP/3（HK QUIC + UDP 443 + Alt-Svc） | 移动/丢包场景个位数 % | 中大，要编译/升级 |
| **P3** | Cloudflare 橙云 | 免费 Brotli + H3 + 边缘缓存 | 中，但可能因多一跳变慢，要 A/B |

---

## 9. 怎么验证每一条都真的生效

```powershell
# 1) 压缩（P0-1）
curl.exe -sS -o NUL -D - -H "Accept-Encoding: gzip" https://ui.xiaochengxu.dev/css/components.css |
  Select-String 'Content-Encoding|Content-Length'
# 期望：Content-Encoding: gzip，Content-Length 从 48977 → ~8000

# 2) 长缓存（P0-2）
$id = (curl.exe -sS https://ui.xiaochengxu.dev/build.json | ConvertFrom-Json).buildId
curl.exe -sS -o NUL -D - "https://ui.xiaochengxu.dev/css/components.css?v=$id" |
  Select-String 'Cache-Control'
# 期望：public, max-age=31536000, immutable
# 反向断言（必须还是 no-cache，否则外部直接引 xui.css 的项目会拿一年旧样式）：
curl.exe -sS -o NUL -D - https://ui.xiaochengxu.dev/css/components.css | Select-String 'Cache-Control'

# 3) @import 瀑布（P1-1）
curl.exe -sS https://ui.xiaochengxu.dev/showcase/ | Select-String '<link rel="stylesheet"'
# 期望：7 条直链，HTML 里不再出现 css/xui.css

# 4) HTTP/3（P3）
curl.exe -sS -o NUL -D - https://ui.xiaochengxu.dev/ | Select-String 'alt-svc'
# 或 Chrome DevTools → Network → 列 "Protocol" 显示 h3
```

浏览器端：DevTools → Network 勾掉缓存，看 **Transferred** 列总和（现在 ~288 KB，目标 ~70 KB）和 **Requests** 数（现在 18–20）。

---

## 10. 备注：改这些地方时门禁要同步

本仓门禁很严，改配置必须同步（否则 CI 直接红，webhook 不会发布）：

1. `scripts/ci-check.mjs` §4 nginx 约定：新增的 `gzip` / `charset` / `map` / `location` 断言；
2. `scripts/ci-check.mjs` §4 反向门禁：`types { }` 那条正则 `\btypes\s*\{` 与 `gzip_types` / `charset_types` 里的 `types` 之间是 `_`，不构成词边界，**不会误伤**，但别真写出独立一行 `types {`；
3. `scripts/ci-check.mjs` §2 资源存在性检查已经把 `?` 之后的部分 `split` 掉了（`u.split("?")[0]`），所以 `?v=` 不会让它误报缺文件，无需改；
4. `scripts/ci-check.mjs` §8：`deploy.sh` 的 `?v=${BUILD_ID}` 注入断言；
5. `tools/deploy/deploy.sh` §5 冒烟：新增"带 `?v=` 有 immutable、不带 `?v=` 仍 no-cache、`Content-Encoding: gzip`"三条断言（`curl` 冒烟要加 `-H "Accept-Encoding: gzip"` 才能看到压缩头）；
6. 压缩建议放在 **mf01 的 vhost**（本仓可控）；如果 HK 侧也开了 gzip，必须给 HK 加 `proxy_set_header Accept-Encoding ""`，**两处只压一次**。
