# 性能实施记录 · 2026-12-01

> 配套：[PERF-AUDIT.md](PERF-AUDIT.md)（问题分析与取证）。
> 这份记录的是**实施**：改了什么、改前改后各测出什么、怎么复现。
> 所有数字都是实测，不是估算；测法见文末「测量方法」。

---

## 一、总览

| 指标 | 实施前 | 实施后 | 变化 |
| --- | ---: | ---: | --- |
| 一次冷访问的请求数 | 16 | 15 | −1（@import 链被拍平） |
| 样式表串行层数 | 2 层 | 1 层 | **少了整整一轮 RTT** |
| 实际过线字节（wire） | 280.5 KB | **72.5 KB** | **−74.6%** |
| gzip 生效资源 | 0 / 16 | 15 / 15 | 全站压缩 |
| 重复访问要回源的请求 | **16 / 16** | **1 / 15** | 只剩 HTML 一个 304 |
| 二次访问 / 断网 | 白屏 | **Service Worker 兜底**（实测停服后仍完整渲染） | 离线可用 |

---

## 二、本地服务实测（`npm run bench`）

同一台机器、同一份站点内容，只换代码：

| 指标 | 实施前 | 实施后 |
| --- | ---: | ---: |
| 请求数（css + @import + js） | 16（2 + 6 + 7） | 15（7 + 0 + 7） |
| 样式表串行层数 cssDepth | 2 | **1** |
| 明文总量 | 280.5 KB | 284.8 KB |
| 过线总量 wire | 280.5 KB | **72.5 KB（−74.6%）** |
| 压缩生效 | 0 / 16 | 15 / 15 |
| 重复访问要回源 | 16 / 16 | **1 / 15（只剩 HTML）** |
| 冷加载墙钟（本地中位数，噪声大） | 20.1 ms | 21.6 ms |
| HTML Content-Type | `text/html; charset=utf-8` | 同（Node 服务本来就带） |

> 明文略增 4.3 KB：新增了 head 内联主题引导、SW 注册脚本和 14 个 `?v=`。
> 压缩后这部分只多 ~0.7 KB，换来「无深色闪帧 + 离线可用」，值。
>
> 墙钟在本地几乎看不出差别（LAN + 空载），**真正的差别在弱网和跨地域**，
> 所以核心指标是「过线字节」和「回源次数」，不是本地毫秒数。

复现：

```powershell
npm run bench                                   # 当前状态
node scripts/bench.mjs --json .tmp/after.json --label after
node scripts/bench.mjs --compare .tmp/before.json .tmp/after.json
```

---

## 三、nginx 层实测（真实 nginx，隔离实例）

**方法**：在 mf01 上用 `nginx 1.30.8` 起了两个**临时实例**（`127.0.0.1:18098` 旧配置 /
`18099` 新配置，独立 pid/日志/prefix，服务同一份站点副本），跑完即销毁。
线上 8088 端口和 `zhai-demo-router` 容器**全程未被触碰**（`docker ps` 无重启）。

`nginx -t`：旧配置 **OK** / 新配置 **OK**（没有告警，`charset_types` 的重复 MIME 警告已修掉）。

| 请求 | 旧 vhost | 新 vhost |
| --- | --- | --- |
| `/showcase/` | 200 · `text/html` · **无压缩** · `no-cache` | 200 · `text/html; charset=utf-8` · **gzip** · `Vary: Accept-Encoding` · `no-cache` |
| `/css/components.css` | 200 · `text/css` · 无压缩 · `no-cache` | 200 · `text/css; charset=utf-8` · **gzip** · `no-cache`（外部直引仍安全） |
| `/css/components.css?v=abc` | 200 · `no-cache` | 200 · **`public, max-age=31536000, immutable`** |
| `/js/xui.js?v=abc` | 200 · `no-cache` | 200 · **immutable** |
| `/showcase/og.png` | 200 · `no-cache` | 200 · **`public, max-age=604800`** |
| `/showcase/icon-192.png` | 200 · `no-cache` | 200 · **`public, max-age=604800`** |
| `/showcase/manifest.webmanifest` | 200 · `application/manifest+json` · 无压缩 | 200 · `application/manifest+json; charset=utf-8` · **gzip** |
| `/` | 302 · `Location: /showcase/` | 302 · `Location: /showcase/`（不变） |
| `/favicon.ico` | 301 · `Location: /showcase/favicon.ico` | 301（不变） |

**过线字节（带 `Accept-Encoding: gzip`）**

| 资源 | 旧 | 新 | 省 |
| --- | ---: | ---: | ---: |
| `/showcase/` (HTML) | 40 346 | **8 142** | 79.8% |
| `/css/components.css` | 48 977 | **8 224** | 83.2% |
| `/js/components.js` | 70 510 | **16 063** | 77.2% |

---

## 四、线上实测（部署后）

**发布记录**：`8d16cf2` · webhook 作业 `20261201T055116Z-8d16cf2` · 2026-12-01T05:51:19Z ·
站点 build-id `8d16cf2@2026-12-01T05:51:19Z` · 改动 15 个文件 / +1656 行。

| 指标 | 部署前 | 部署后（实测） |
| --- | ---: | ---: |
| 请求数 | 16 | 15 |
| 样式表串行层数 | 2 | **1** |
| 过线字节（wire） | 280.5 KB | **72.1 KB（−74.7%）** |
| gzip 生效资源 | 0 / 16 | **15 / 15** |
| 重复访问要回源 | **16 / 16** | **1 / 15** |
| HTML / CSS `Content-Type` | `text/html` / `text/css` | **带 `; charset=utf-8`** |
| 冷加载墙钟（本机→公网中位数） | 163.2 ms | 150.8 ms |
| `Alt-Svc` | 无 | **`h3=":443"; ma=3600`**（当天稍后在边缘启用，见 §五 P3） |

逐条复核（`curl`，外网）：

```text
/css/components.css?v=8d16cf2@2026-12-01T05:51:19Z
  → 200 · Cache-Control: public, max-age=31536000, immutable · Content-Encoding: gzip · Vary: Accept-Encoding
/css/components.css                       → 200 · Cache-Control: no-cache（外部直引安全）
/showcase/sw.js                           → const VERSION = "8d16cf2@2026-12-01T05:51:19Z"
/showcase/ 页面                            → meta build-id = 8d16cf2@2026-12-01T05:51:19Z · 14 个 ?v= 引用 · defer 7 个 · 不再引 xui.css
/showcase/og.png                          → Cache-Control: public, max-age=604800
```

`deploy.sh` 的新增冒烟断言在真实发布里全部通过（`gzip /css/components.css -> gzip`、
`带 ?v= 的 css -> immutable`、`不带 ?v= 的 css -> no-cache`、`页面资源版本化 -> yes`、
`SW 缓存名 -> 8d16cf2@…`）；任何一条不满足都会整体回滚并保留 `ui.prev`。

复测命令：

```powershell
node scripts/bench.mjs --url https://ui.xiaochengxu.dev --label prod-after
```

---

## 五、逐项变更

### P0-1 静态压缩（gzip）

- `deploy/xiaozhai/90-ui.conf`：`gzip on` + `gzip_vary` + `gzip_comp_level 6` +
  `gzip_min_length 256` + `gzip_proxied any` + `gzip_types`（显式列 css/js/json/svg/webmanifest）。
- `scripts/serve.mjs`：本地也按同一口径 gzip（`Content-Encoding` + `Vary`），本地/线上不再两套行为。
- **为什么放 mf01 而不是香港**：香港是 `proxy_pass`，会原样透传 `Content-Encoding`；
  本仓能改的只有 mf01 的 vhost。若将来香港也开 gzip，必须加 `proxy_set_header Accept-Encoding ""`，
  免得两层各压一次。

### P0-2 版本化 + 长缓存（`?v=<build-id>`）

- `tools/deploy/deploy.sh`：发布时给页面里 14 个 css/js 引用追加 `?v=<commit>@<builtAt>`，
  先抹旧版本号再统一追加 → **幂等**（已模拟验证：跑 1 次和跑 3 次结果一致，都是 14 个）。
- `deploy/xiaozhai/90-ui.conf`：`map $args $xui_asset_cache` —— 带 `v=` 才
  `immutable`，不带版本号仍然 `no-cache`（保证外部项目直接引 `css/xui.css` 不会被钉死）。
- 图标族 / og.png：`max-age=604800`（文件名不变、内容基本不变）。
- HTML 保持 `no-cache`：构建号和自动刷新依赖它每次回源确认。

### P1-1 干掉 `@import` 瀑布

- `showcase/index.html`：把 `css/xui.css`（445 B 的壳 + 6 条 `@import`）换成 7 个直链，
  层叠顺序与 `xui.css` 完全一致。`css/xui.css` 本身保留，供外部项目一站式引用。
- 收益：首绘少一整轮串行 RTT（本机测 CSS 单请求 TTFB 110–190 ms）。
- 门禁：`ci-check.mjs` 断言「不许再引 xui.css」+「6 个直链顺序不许乱」。

### P1-2 主题引导（消除深色闪帧）

- `showcase/index.html` 的 `<head>` 内联一段只读脚本，抢在首帧前把
  `data-theme / data-skin / data-density / data-motion / lang / data-window` 写好。
- 口径与 `js/theme.js` 的 `applyDOM()` 对齐（`amber`/`default`/`full` 是**删属性**不是设值；
  `system` 按 `prefers-color-scheme` 解析；URL 深链优先级最高）。
- 已知例外：`skin=custom` 需要 `deriveAccentPalette()` 现算色阶，内联脚本算不了，会留一帧默认色。

### P1-3 `defer` + 轮询超时 + charset

- 7 个 `<script>` 加 `defer`（不改变执行顺序，但不再阻塞可交互）。
- `js/build.js`：`fetch` 加 `AbortController` 8s 超时 —— 原来的 `tick()` 是「等本次结束才排下一次」，
  fetch 在坏路径上挂死就等于轮询静默停摆。
- nginx `charset utf-8` + `charset_types text/css application/json application/manifest+json image/svg+xml`
  （只列默认表里没有的，否则 `nginx -t` 会告警 duplicate MIME type）。

### P2 Service Worker（离线 + 二次访问零回源）

- 新增 `showcase/sw.js`：缓存名 = 构建号（`__BUILD_ID__` 由发布脚本注入）。
  - **导航永远 network-first**（新构建号立刻生效，绝不把旧 HTML 塞回给用户）；
  - **`/build.json` 永远直连**（缓存住它 = 自动刷新永久失效）；
  - 版本化静态资源 cache-first（`v` 对不上本次构建的请求直接放行，不污染新缓存）；
  - activate 时清掉其它 `xui-*` 缓存。
- `showcase/index.html` 注册：`updateViaCache: "none"`，首次安装不刷新，
  换上新 SW 才 `controllerchange → reload` 一次。
- **实测**：本地停掉服务后再刷新，页面**完整渲染**（截图字节完全一致）→ 离线兜底生效。

### P3 HTTP/3

**已启用**（2026-12-01 当天下午补上，详见 [deploy/hk/README.md](deploy/hk/README.md)）。

- 侦察结论：香港边缘是容器 `nginx-edge`（`nginx:1.30.7-alpine`，`--network host`），
  **编译带 `--with-http_v3_module`**；同机 `00-sites.conf` / `00-sites-com.conf` 早在
  2026-11-22 就全量开了 h3，日志里已有真实 `HTTP/3.0` 请求 → **UDP 443 端到端可达、
  安全组不用改**；唯一漏网的就是 `xiaochengxu.dev.conf`（2026-11-03 写的，早于 H3 上线）。
- 改动：只给它加两行（`listen 443 quic;` + `add_header Alt-Svc 'h3=":443"; ma=3600' always;`），
  与边缘其它站点同口径（`ma=3600`、不加 `reuseport`、共享既有 UDP 443 套接字）。
- 生效方式：备份 → `docker exec nginx-edge nginx -t` → `nginx -s reload`
  （**无需重启容器**：UDP 套接字已由其它 server 块创建，reload 直接复用）。
  备份：`/etc/nginx/conf.d/xiaochengxu.dev.conf.bak-h3-20261201-135945`。
- 验证：`nginx -T` 生效配置里能看到这两行（第 2640 / 2656 行）；
  外网 `curl -I https://ui.xiaochengxu.dev/showcase/` 返回 `Alt-Svc: h3=":443"; ma=3600`；
  同边缘三个 vhost 冒烟 200/302/404 正常，无回归。
- 客户端侧：本机与无头浏览器都走 **TCP-only 代理**，Chromium 不会用 QUIC
  （抓 `udp port 443` 为 0 包），所以"看不到 h3"是客户端环境限制；
  真机 Chrome 用 DevTools → Network → **Protocol** 列确认（首次仍 h2，下一次新连接升 h3）。
- 源文件同步：私有运维仓 `qcloud/xiaozhai-dev/hk/xiaochengxu.dev.conf` 已同步
  （sha256 `6cb3d5e6…`，与线上一致），否则下次照 RUNBOOK `scp` 会把 H3 覆盖掉。

---

## 六、门禁与冒烟同步（否则 CI 会红 / 发布不会生效）

| 位置 | 新增断言 |
| --- | --- |
| `scripts/ci-check.mjs` §1 | 必需文件加 `showcase/sw.js`（24 项） |
| `scripts/ci-check.mjs` §3 | JS 语法检查覆盖 `showcase/sw.js`（12 个） |
| `scripts/ci-check.mjs` §4 | vhost 性能口径 8 条：`gzip on` / `gzip_vary` / `gzip_types` / `gzip_proxied` / `charset utf-8` / `map $args` / `$xui_asset_cache` / css-js location（判前先剥注释并折叠空白，注释里提到不算） |
| `scripts/ci-check.mjs` §9（新） | 首绘不瀑布（不许引 xui.css + 6 个直链顺序）· `defer` 全覆盖 · 主题引导在 `<head>` · SW 注册/占位/放行 `build.json` · deploy 注入 `?v=` 与 SW 构建号 · 本地服务同口径 · 轮询超时 |
| `tools/deploy/deploy.sh` §1 | 包内必须有 `showcase/sw.js` |
| `tools/deploy/deploy.sh` §2 | 注入 `?v=<build-id>`（幂等）+ 注入 SW 构建号 |
| `tools/deploy/deploy.sh` §5 | **硬断言**：gzip 真的生效（css + HTML）· 带 `?v=` 是 immutable · 不带 `?v=` 仍 no-cache · 页面 14 个引用带版本 · sw.js 构建号一致；任一失败整体回滚 |
| `tools/deploy-xiaozhai.ps1` §5 | **报警级**（公网层受香港一跳影响，不该挡住发布）：gzip / immutable / no-cache / 页面 `?v=` / sw.js 构建号 |

`npm run ci` 当前：**verify 50/50 + ci-check 14/14 全绿**。

---

## 七、还没做的（明确留白）

1. **HTTP/3 已在边缘启用**（2026-12-01，见 §五 P3 与 deploy/hk/README.md）。
   客户端侧请用真机 Chrome 的 Protocol 列确认；本机/无头浏览器走 TCP-only 代理，不会用 QUIC。
2. **已发布**：`8d16cf2` 已由 webhook 部署上线（见 §四）。后续再改，push 即发布；
   发布后跑 `node scripts/bench.mjs --url https://ui.xiaochengxu.dev` 复核。
3. **`?v=` 让 HTML 每次发布都变**（本来就变），所以 HTML 的 304 无法消除 —— 这是自动刷新的代价，认了。
4. ~~**brotli 没上**~~ → **2026-12-03 已上**：mf01 装了 brotli CLI，发布期预压缩 `.br` + 容器
   `brotli_static on`，八站 br 实测命中；比 gzip 再省约 20%（对 ui 就是 CSP/JS 那几十 KB）。
5. ~~**隧道税没消**~~ → **已消**：静态目录已经直接放在香港（`/srv/sites/xiaochengxu`，
   容器本地服务，边缘 `proxy_pass 127.0.0.1:8082`），隧道只剩 `webhook.xiaochengxu.dev`。
   实测容器直取 0.3 ms、公网单资源 21–38 ms、304 再验证 15–22 ms。
   **剩下最贵的一段是「客户端 ↔ 香港」的 RTT 与连接建立**，不是回源穿透。

---

## 八、测量方法（可复现）

```powershell
# 1) 本地前后对比：scripts/bench.mjs 自带起停服务
node scripts/bench.mjs --json .tmp/perf/after-local.json --label after
node scripts/bench.mjs --compare .tmp/perf/before-local.json .tmp/perf/after-local.json

# 2) 线上：同一份基准打公网
node scripts/bench.mjs --url https://ui.xiaochengxu.dev --label prod

# 3) nginx 层（本文 §三 的测法）：起两个临时实例，跑完即销毁
#    - 同一份站点副本，root 指向 /tmp/xui-verify/site/ui
#    - 只改 listen 端口与被测 vhost，其余逐字相同
#    - nginx -t 两个都要过，再用 curl -H 'Accept-Encoding: gzip' 对比响应头
```

`scripts/bench.mjs` 的口径（为什么这么算）：

- `bytes.raw` = 解压后字节；`bytes.wire` = **实际过线字节**（压缩开关只体现在这里）；
- `cssDepth` = 样式表最深串行层数（`@import` 会让第 2 层必须等第 1 层回来）；
- `repeatLoad.revalidate` = 由 `Cache-Control` 推导的「重复访问还必须发出去的请求数」
  （`no-cache`/`no-store`/`max-age=0` → 要回源；`max-age>0`/`immutable` → 命中本地缓存）。
