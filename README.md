# Xiaochengxu Dev UI (`XUI`)

从 `xiaozhai-dev-music-player` 提炼并融合 `color-picker` 动态配色能力与 `brandui` 令牌门禁纪律的**通用高密度桌面 / Web UI 设计系统**。

面向 **文本编辑器 / IDE、视频编辑器 / NLE、聊天工具、网盘 / 文件管理器、常驻迷你小窗** 等多形态软件，**零外部依赖、零构建即可使用**（支持直接 `file://` 打开、WebView2 / wry / Tauri / Electron / 任意现代 Web 框架）。

- **在线展厅**：<https://ui.xiaochengxu.dev/>（全部组件与 4 类软件场景可交互）
- **源码**：<https://github.com/xiaochengxu-dev/ui>

---

## 目录结构

```text
xiaozhai-dev-ui/
├── tokens/
│   └── tokens.json          # 机器可读令牌源（DTCG 风格：双主题 + 6套皮肤 + 间距/排版/动效/层级）
├── css/
│   ├── xui.css              # 一站式入口（按层叠顺序导入全部样式）
│   ├── tokens.css           # 全部 CSS 变量（暗色默认 / 白天 / 6皮肤 / 3密度 / 4动效档位）
│   ├── reset.css            # 重置、焦点环、桌面滚动条、排版工具类
│   ├── motion.css           # 克制的动效曲线与微交互动画 + 减弱/无动效兜底
│   ├── layout.css           # 应用壳、标题栏、活动栏、可折叠侧栏、状态栏、拖拽分栏 SplitPane
│   ├── components.css       # 21 类高频通用组件（全部严格消费 var() 令牌）
│   └── responsive.css       # 4 档响应式断点 + @container 容器查询适配
├── js/
│   ├── theme.js             # 主题/换皮/自定义主色派生/密度/动效引擎 + 跨窗口 BroadcastChannel 同步
│   ├── i18n.js              # 多语言引擎（zh-CN / en-US、插值、DOM 绑定、RTL、字节/时长/时间码格式化）
│   ├── icons.js             # 50+ 零外链内联 SVG 图标集
│   ├── components.js        # Toast / Dialog(焦点陷阱) / Drawer / ContextMenu / CommandPalette(Ctrl+K) / SplitPane / VirtualList
│   ├── xui.js               # 统一入口 window.XUI
│   └── build.js             # 构建号 & 自动刷新（轮询 build.json，发布后页面自己刷新）
├── locales/
│   ├── zh-CN.json
│   └── en-US.json
├── scripts/
│   ├── verify.mjs           # 零依赖设计系统门禁（未定义变量 + 硬编码色值扫描 + 全皮肤 WCAG 对比度 + 词典对齐）
│   ├── serve.mjs            # 零依赖本地静态预览服务（gzip / ?v= 长缓存 / 构建号，口径与线上一致）
│   ├── bench.mjs            # 加载基准：请求数 / 过线字节 / 串行层数 / 回源次数，改前改后可对比
│   └── ci-check.mjs         # 可发布性门禁（资源引用 / 语法 / vhost 约定 / 性能口径 / 仓库卫生）
├── showcase/                # 交互式组件展厅 + 4大软件场景实时演示
│   ├── index.html
│   ├── showcase.css
│   ├── showcase.js
│   ├── sw.js                # Service Worker：缓存名=构建号，导航 network-first，离线兜底
│   ├── favicon.svg          # 图标视觉源：其余栅格图标都按这份几何生成
│   ├── favicon.ico          # 16/32/48 兜底（老客户端 / 书签 / 抓取器）
│   ├── apple-touch-icon.png # iOS / iPadOS 添加到主屏
│   ├── icon-192.png · icon-512.png · icon-maskable-512.png
│   ├── manifest.webmanifest # PWA 安装 / 主屏图标清单
│   └── og.png               # 1200×630 链接预览卡（og:image / twitter:image）
├── deploy/
│   ├── xiaozhai/
│   │   └── 90-ui.conf       # ui.xiaochengxu.dev 的 nginx vhost（mf01 演示分发层）
│   └── hk/                  # 香港边缘的 HTTP/3 落地说明（本仓不自动发布，需人工执行）
├── tools/
│   ├── deploy-xiaozhai.ps1  # 发布到 https://ui.xiaochengxu.dev（打包 → scp → 原子替换 → reload → 验证）
│   └── gen-icons.ps1        # 图标 / 分享卡生成器（GDI+，零依赖）
└── LICENSE                  # MIT
```

> **图标族怎么维护**：`showcase/favicon.svg` 是唯一视觉源，`favicon.ico`、`apple-touch-icon.png`、
> `icon-192/512.png`、`icon-maskable-512.png`、`og.png` 全部由 `tools/gen-icons.ps1` 按同一套几何
> （32 网格 / 圆角 7 / X 笔画 3.4 / 强调色 `#FF7A45`）生成 —— 二进制不进「手改」流程。
>
> 改图形只改 SVG，再跑 `powershell -NoProfile -ExecutionPolicy Bypass -File tools/gen-icons.ps1` 重生成。`npm run ci` 会校验 manifest 里声明的
> 尺寸和 PNG 实际像素是否一致、maskable 是否存在、`og.png` 是不是 1200×630，改漏一个就红。

---

## 五维正交能力

所有视觉与语言状态均挂载在 `<html>` 属性上，互不干扰、任意组合：

| 维度 | HTML 属性 | 可选值 | 适用场景 |
| --- | --- | --- | --- |
| **明暗主题** | `data-theme` | 默认 `dark` / `light`（JS 支持 `system` 跟随系统） | 昼夜切换，白天模式下各皮肤自动校准至 WCAG AA ≥ 4.5:1 |
| **主题皮肤** | `data-skin` | `amber`（默认） / `jade` / `azure` / `violet` / `crimson` / `slate` / `custom` | 品牌换皮；`slate` 为中性灰，适合视频调色/修图避免干扰画面；`custom` 支持任意 Hex 自动派生色阶与前景色 |
| **信息密度** | `data-density` | `compact` / `default` / `comfortable` | 编辑器 & 视频剪辑用 `compact`；网盘 & 聊天用 `default`；触控/平板用 `comfortable` |
| **动效档位** | `data-motion` | `full`（默认） / `subtle` / `reduced`（短而轻） / `none`（无动效） | 兼顾顺滑微交互与低延迟/无障碍需求；系统 `prefers-reduced-motion` 时默认落到 `none`，用户显式选择始终优先 |
| **多语言** | `lang` & `dir` | `zh-CN` / `en-US` / 任意注册语言（自动识别 RTL） | 声明式 `data-i18n` 绑定 + 文件大小/时长/时间码格式化 |

---

## 30 秒接入新项目

```html
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="theme-color" content="#0B0C0E">
  <link rel="stylesheet" href="../xiaozhai-dev-ui/css/xui.css">
</head>
<body>
  <div class="xui-shell">
    <header class="xui-topbar">
      <strong data-i18n="app.title">My App</strong>
      <button class="xui-btn is-primary" onclick="XUI.theme.toggleMode()">切换明暗</button>
    </header>
    <main class="xui-main"><!-- 业务内容 --></main>
  </div>

  <script src="../xiaozhai-dev-ui/js/theme.js"></script>
  <script src="../xiaozhai-dev-ui/js/i18n.js"></script>
  <script src="../xiaozhai-dev-ui/js/icons.js"></script>
  <script src="../xiaozhai-dev-ui/js/components.js"></script>
  <script src="../xiaozhai-dev-ui/js/xui.js"></script>
  <script>
    XUI.init({ theme: { mode: "dark", skin: "amber" }, i18n: { defaultLocale: "zh-CN" } });
  </script>
</body>
</html>
```

### 常用 Runtime API

```js
// 明暗 & 换皮（自动持久化 + BroadcastChannel 跨多窗口实时同步）
XUI.theme.setMode("light");              // "dark" | "light" | "system"
XUI.theme.setSkin("jade");               // "amber" | "jade" | "azure" | "violet" | "crimson" | "slate"
XUI.theme.setCustomAccent("#14B8A6");    // 任意 Hex 自动生成 hover/active/soft/ring + WCAG 文字色
XUI.theme.setDensity("compact");         // "compact" | "default" | "comfortable"
XUI.theme.setMotion("subtle");           // "full" | "subtle" | "reduced"

// 多语言 & 本地化格式化
XUI.i18n.register("zh-CN", { "editor.save": "已保存 {file}" });
XUI.i18n.setLocale("en-US");
XUI.i18n.formatBytes(153600000);         // "146 MB"
XUI.i18n.formatTimecode(124.5, 30);      // "00:02:04:15"

// 交互组件
XUI.ui.toast("保存成功", { type: "success", actionLabel: "撤销", onAction: () => {} });
XUI.ui.confirm({ title: "删除文件", message: "确认永久删除？", danger: true });
XUI.ui.commandPalette({ commands: [{ label: "切换白天/黑夜", shortcut: "T", action: () => XUI.theme.toggleMode() }] });

// 构建号 & 自动刷新（可选；页面里带 <meta name="build-id"> 时生效）
XUI.build.id;                            // "cece290@2026-12-01T03:30:00Z"
XUI.build.watch({ interval: 30000 });    // 轮询 ../build.json，发布端换版本就自动刷新
```

### URL 深链参数（适合多窗口 / WebView2 启动参数）

支持直接在 URL 中覆盖初始状态：
`?theme=light&skin=azure&density=compact&motion=subtle&lang=en-US&window=bare`

---

## 各类型软件推荐搭配

| 软件形态 | 推荐密度 | 推荐皮肤 | 核心布局 & 组件组合 |
| --- | --- | --- | --- |
| **文本编辑器 / IDE** | `compact` | `azure` / `amber` | `.xui-activity-bar` + `.xui-tree` + `.xui-tabs-list.is-editor` + `.xui-split` + `.xui-statusbar` + `CommandPalette` |
| **视频编辑器 / NLE** | `compact` | `slate` / `crimson` | `.xui-split[data-dir="vertical"]` + `.xui-timeline` + `.xui-clip` + `.xui-slider` + `.xui-inspector` + `formatTimecode` |
| **聊天工具 / IM** | `default` | `jade` / `violet` | 三栏壳 + `.xui-avatar` + `.xui-chat-msg` / `.xui-chat-bubble` + `.xui-drawer`（话题抽屉） |
| **网盘 / 文件管理** | `default` | `azure` / `amber` | `.xui-sidebar` + `.xui-breadcrumb` + `.xui-vlist`（万级文件虚拟滚动）+ `.xui-menu`（右键菜单）+ `.xui-progress` |

---

## 本地运行与校验

```bash
# 启动交互式展厅（包含组件库 + 4大软件场景实时预览）
npm run serve
# 然后访问 http://127.0.0.1:4178/

# 设计系统门禁（变量完整性 / 零硬编码色值 / 全皮肤 WCAG 对比度 / 词典一致性）
npm run verify

# CI 用的完整门禁 = 设计系统门禁 + 可发布性门禁（资源引用 / JS·JSON 语法 / vhost 约定 / 性能口径 / 脚本编码）
npm run ci

# 加载基准：请求数 / 过线字节 / 样式表串行层数 / 重复访问回源数（改前改后各跑一次即可对比）
npm run bench
node scripts/bench.mjs --url https://ui.xiaochengxu.dev   # 直接量线上
node scripts/bench.mjs --compare .tmp/before.json .tmp/after.json
```

> 本仓零依赖：克隆下来就能跑，没有 `npm install` 这一步。CI 里有一条「确认仍是零依赖」的检查，
> 谁加了依赖会直接失败，避免门禁在流水线上静默失效。

---

## 发布与 CI/CD（<https://ui.xiaochengxu.dev>）

线上展厅是**纯静态托管**，无构建步骤：`css/`、`js/`、`locales/`、`tokens/`、`showcase/` 原样下发。
所以「构建」只是打包，「发布」= 换目录 + reload。

### 自动发布：推送即上线

```bash
git push origin main        # 就这样
```

链路里 **GitHub 侧不存任何服务器凭据**，只发一个带 HMAC-SHA256 签名的 HTTP 请求：

```
GitHub push
  → https://webhook.xiaochengxu.dev/hooks/github      香港 nginx（*.xiaochengxu.dev 泛域证书，只放行 /hooks/）
  → frps :20073 → mf01 zhai-frpc → 127.0.0.1:9091  现成隧道，服务器不需要公网入站
  → webhookd      校验签名 → 按 repo+branch 过滤 → 同 sha 去重 → 入队（**只入队，不执行**）
  → webhook-worker 串行认领 → projects/xiaozhai-ui.sh
  → 同步仓库 → 本仓门禁 → 打包 → tools/deploy/deploy.sh → 公网自校验
```

流水线在私有仓 `xiaochengxu-dev/webhook` 的 `projects/xiaozhai-ui.sh`，依次做：

1. **门禁**：`node scripts/verify.mjs` + `node scripts/ci-check.mjs`（不绿不发布，线上保持不动）
2. **打包**：白名单目录 + `README/LICENSE` + `build.json`（buildId / commit / commitShort / 构建时间 / repo）
3. **落地**（本仓 `tools/deploy/deploy.sh`，与本地手工发布同一份）：包内容校验 → 原子 rename 换目录（旧版本留 `ui.prev`）→ vhost 内容比对（没变就不碰）→ `nginx -t` → `reload` → 本机 6 项冒烟（含 `build.json` commit 比对）
4. **公网自校验**：`/` 必须 302 到 `https://ui.xiaochengxu.dev/showcase/`（且不许出现内网端口 `:8088`）、跟随跳转 200、关键资源 200、线上 `build.json` 的 buildId / commit 必须等于本次发布

任何一步失败都会**整体回滚**（站点目录 + vhost 一起还原并 reload），不会留下「文件换了但没生效」的中间态。

> 早期方案是 GitHub Actions 直接 SSH 进 mf01，但那需要在 GitHub 存一把服务器私钥。
> 现在改成 webhook：GitHub 只持有一把本项目的 HMAC secret（泄漏也只能伪造本仓的 push 事件，
> 且签名不对会被拒），执行权完全留在服务器侧。

`.github/workflows/ci.yml` 仍在每次推送 / PR 上跑门禁（纯校验、不部署），
作用是让「这次提交能不能发」在 PR 页面上就能看到，不用等部署作业。

### 构建号：发布后页面自动刷新

纯静态站没有内容哈希文件名，发布后用户手里那份 HTML 可能还是旧的，不 F5 就看不到新版本。
所以页面自带一个构建号，轮询发布端发现版本变了就自己刷新：

- **口径**：`buildId = <commitShort>@<builtAt>`，与 `build.json` 里的字段同源
  （例：`cece290@2026-12-01T03:30:00Z`；本地 `-dirty` 发布就是 `cece290@…-dirty`）。
  `build.json` 与工作区其它站点同一套 schema：`buildId` / `commit`（40 位 sha）/
  `commitShort`（7 位）/ `builtAt`（UTC ISO8601）/ `repo`，**唯一真源就是这份 JSON**。
- **注入**：`tools/deploy/deploy.sh` 落地时把 `showcase/index.html` 里的
  `<meta name="build-id">` 改成 `build.json` 里的 buildId，并断言线上页面里的 id 与 `build.json` 一致——
  注入没落地就整体回滚，不会留下「页面永远不刷新」的静默故障。
- **轮询**：`js/build.js` 每 30s 请求一次 `/build.json`（`no-store` + `cb=` 绕缓存），
  发现 buildId 变了就提示「发现新版本 …」再自动刷新；页面不可见 / 离线时不轮询，
  回到前台或恢复网络立刻补一次检查。
- **防刷新风暴**：同一个 id 60s 内只刷新一次；若刚为某版本刷新过、页面却仍带旧 id
  （注入失败或 CDN 还缓存着旧 HTML），直接停手，不把浏览器刷成风车。
- **本地**：`npm run serve` 用站点文件的 mtime 派生 `dev-<hash>`（3s 轮询），
  改一行 `css/`、`js/`、`showcase/` 文件，页面就自己刷新，不用手点 F5。

要关掉自动刷新：删掉 `showcase/index.html` 里的 `<script src="../js/build.js"></script>`
（或调用 `XUI.build.watch({ enabled: false })`）；没有构建号时只做「基线比对」——
只认打开页面之后发生的变化，不会平白刷新。

### 性能口径：压缩 / 长缓存 / Service Worker / HTTP3

改完实测：**过线字节 280.5 KB → 72.5 KB（−74.6%）**，**重复访问回源 16 个 → 1 个**，
二次访问与断网由 Service Worker 兜底。完整前后数据见 [PERF-RESULTS.md](PERF-RESULTS.md)，
问题取证见 [PERF-AUDIT.md](PERF-AUDIT.md)。

| 机制 | 做法 | 为什么这么做 |
| --- | --- | --- |
| **静态压缩** | mf01 vhost `gzip on` + `gzip_vary` + 显式 `gzip_types`（nginx 默认只压 `text/html`）；`scripts/serve.mjs` 同口径 | 香港边缘是 `proxy_pass`，`Content-Encoding` 原样透传，所以在 mf01 压就能生效 |
| **长缓存** | 发布时给 14 个 css/js 引用追加 `?v=<build-id>`；`map $args` 让**带 `v=` 才 immutable**，不带版本号仍 `no-cache` | 文件名没有内容哈希，用查询串当版本；外部项目直引 `css/xui.css` 时没有版本号，必须保持可刷新 |
| **HTML** | 始终 `no-cache`（304 很便宜） | 构建号与自动刷新依赖它每次回源确认 |
| **图标族** | `favicon.* / icon-*.png / apple-touch-icon / og.png` → `max-age=604800` | 内容基本不变，别让它们跟着每次访问排队回源 |
| **首绘** | `index.html` 直链 7 个 CSS（不再经 `css/xui.css` 的 `@import` 链） | `@import` 要多等一整轮 RTT（本机实测 110–190 ms） |
| **主题** | `<head>` 内联只读脚本，首帧前写好 `data-theme/data-skin/...` | 否则浅色用户会先看到一帧深色再跳（FOUC） |
| **Service Worker** | `showcase/sw.js`，缓存名 = 构建号；**导航 network-first**、`build.json` 永远直连 | 缓存名随版本换 → 不留旧缓存；导航走网络 → 新构建号立刻生效，不抢自动刷新的活 |
| **HTTP/3** | 已在香港边缘启用（`nginx-edge` 自带 `--with-http_v3_module`，`Alt-Svc: h3=":443"; ma=3600`），边缘改动不进本仓发布链路 | 落地与回滚见 [deploy/hk/README.md](deploy/hk/README.md) |

门禁已经把上面这些钉住了（`ci-check.mjs` §4 性能口径 + §9 性能链路，
`deploy.sh` 冒烟硬断言 gzip / `?v=` immutable / SW 构建号），**配了但没生效会直接红或整体回滚**。


### 手动发布 / 演练 / 回滚

```powershell
# 本机当前工作副本直接发（含未提交改动，buildId 会标 -dirty）；紧急通道，走 SSH 而非 webhook
./tools/deploy-xiaozhai.ps1
# 被执行策略拦截时：powershell -ExecutionPolicy Bypass -File tools/deploy-xiaozhai.ps1

# 只演练：门禁 + 打包 + 远端解包校验，线上目录不动
./tools/deploy-xiaozhai.ps1 -DryRun
# 外网走香港公网入口（不经 WireGuard）
./tools/deploy-xiaozhai.ps1 -SshHost mf01-frp

# 只换静态文件，不动 vhost
./tools/deploy-xiaozhai.ps1 -SkipConf
```

部署服务运维（在 mf01 上）：

```bash
bash ~/webhook/bin/ctl.sh status          # 队列 + 最近作业 + 健康
bash ~/webhook/bin/ctl.sh logs xiaozhai-ui # 本项目最近一次作业日志
bash ~/webhook/bin/ctl.sh retry-failed    # 把失败作业重新入队
```

GitHub 上也能重投：仓库 Settings → Webhooks → Recent Deliveries → **Redeliver**（同 sha 30 分钟内会去重）。

回滚（远端）：

```bash
# 回到上一个版本（每次发布都会把旧目录留成 ui.prev）
mv ~/zhai-demo/nginx/html/ui.prev ~/zhai-demo/nginx/html/ui \
  && docker exec zhai-demo-router nginx -s reload
```

### 一次性配置（换机 / 换密钥时照做）

这条链路上只有**一把**密钥：`HOOK_SECRET_XIAOZHAI_UI`，两边必须一致。

1. 服务器：`mf01:~/webhook/.env`（600）里有 `HOOK_SECRET_XIAOZHAI_UI=<随机串>`
   （`~/webhook/tools/install-server.sh` 会给注册表里缺 secret 的项目自动生成）
2. GitHub：仓库 Settings → Webhooks → `https://webhook.xiaochengxu.dev/hooks/github`，
   事件只勾 **Push**，Content type `application/json`，Secret 填上面那串

换 secret / 撤销：

```bash
# 服务器：改 .env 后重启 webhookd；GitHub：Webhook 里改 Secret
sudo systemctl restart webhookd

# 彻底下线本仓的自动发布：GitHub 里禁用/删除该 webhook（服务器侧无需任何改动）
```

`tools/deploy/install-server.sh` 仍保留「给公网 SSH 入口追加/撤销受限公钥」的能力，
但只用于**应急**（比如某次要绕过 webhook 从一台外来机器发布）；日常发布不需要它。

### 链路与文件

链路：Cloudflare DNS（`*` 泛解析）→ 香港 nginx → frps 隧道 → mf01 的 `zhai-demo-router`（按 `Host` 分发）→
`~/zhai-demo/nginx/html/ui/`；vhost 为 [`deploy/xiaozhai/90-ui.conf`](deploy/xiaozhai/90-ui.conf)。
新增一级子域无需改 DNS / 证书 / 隧道，只需本仓的 vhost 与一次 reload。

| 项 | 位置 |
| --- | --- |
| 站点根 | `mf01:~/zhai-demo/nginx/html/ui/`（容器内 `/usr/share/nginx/html/ui`） |
| 上一版本 | `mf01:~/zhai-demo/nginx/html/ui.prev`（回滚用） |
| vhost | `mf01:~/zhai-demo/nginx/conf.d/90-ui.conf`（本仓 `deploy/xiaozhai/90-ui.conf` 为唯一源） |
| 自动发布 | 私有仓 `xiaochengxu-dev/webhook`：`config/projects.json` + `projects/xiaozhai-ui.sh` |
| 部署逻辑 | 本仓 `tools/deploy/deploy.sh`（webhook 与本地脚本共用同一份） |
| 应急入口 | `mf01:~/bin/xui-deploy`（stub，只接受 `deploy` / `dry-run`，供本地脚本经 SSH 调用） |
| 溯源 | <https://ui.xiaochengxu.dev/build.json> — buildId / commit（40 位）/ commitShort / UTC 构建时间 / repo；页面构建号就是它的 `buildId`，变了页面自动刷新 |
| 缓存 | HTML `no-cache`；css/js 带 `?v=<build-id>` 时一年 `immutable`，不带版本号仍 `no-cache`；图标族一周 |
| 压缩 | mf01 vhost `gzip`（显式 `gzip_types` + `gzip_vary`）；实测 280.5 KB → 72.5 KB |
| 离线 | `showcase/sw.js`（缓存名 = 构建号，导航 network-first）—— 见 [PERF-RESULTS.md](PERF-RESULTS.md) |
| `SSH` 入口 | 内网 `ssh mf01`（WireGuard `10.13.13.4`）· 公网 `ssh mf01-frp`（`190.92.241.251:22023`） |

> 运维档案（链路、排障、回归清单）见私有仓 `qcloud/xiaozhai-dev/`。
