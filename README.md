# Xiaozhai Dev UI (`XUI`)

从 `xiaozhai-dev-music-player` 提炼并融合 `color-picker` 动态配色能力与 `brandui` 令牌门禁纪律的**通用高密度桌面 / Web UI 设计系统**。

面向 **文本编辑器 / IDE、视频编辑器 / NLE、聊天工具、网盘 / 文件管理器、常驻迷你小窗** 等多形态软件，**零外部依赖、零构建即可使用**（支持直接 `file://` 打开、WebView2 / wry / Tauri / Electron / 任意现代 Web 框架）。

- **在线展厅**：<https://ui.xiaozhai.dev/>（全部组件与 4 类软件场景可交互）
- **源码**：<https://github.com/xiaozhai-dev/ui>

---

## 目录结构

```text
xiaozhai-dev-ui/
├── tokens/
│   └── tokens.json          # 机器可读令牌源（DTCG 风格：双主题 + 6套皮肤 + 间距/排版/动效/层级）
├── css/
│   ├── xui.css              # 一站式入口（按层叠顺序导入全部样式）
│   ├── tokens.css           # 全部 CSS 变量（暗色默认 / 白天 / 6皮肤 / 3密度 / 3动效档位）
│   ├── reset.css            # 重置、焦点环、桌面滚动条、排版工具类
│   ├── motion.css           # 克制的动效曲线与微交互动画 + 减弱动效兜底
│   ├── layout.css           # 应用壳、标题栏、活动栏、可折叠侧栏、状态栏、拖拽分栏 SplitPane
│   ├── components.css       # 21 类高频通用组件（全部严格消费 var() 令牌）
│   └── responsive.css       # 4 档响应式断点 + @container 容器查询适配
├── js/
│   ├── theme.js             # 主题/换皮/自定义主色派生/密度/动效引擎 + 跨窗口 BroadcastChannel 同步
│   ├── i18n.js              # 多语言引擎（zh-CN / en-US、插值、DOM 绑定、RTL、字节/时长/时间码格式化）
│   ├── icons.js             # 50+ 零外链内联 SVG 图标集
│   ├── components.js        # Toast / Dialog(焦点陷阱) / Drawer / ContextMenu / CommandPalette(Ctrl+K) / SplitPane / VirtualList
│   └── xui.js               # 统一入口 window.XUI
├── locales/
│   ├── zh-CN.json
│   └── en-US.json
├── scripts/
│   ├── verify.mjs           # 零依赖设计系统门禁（未定义变量 + 硬编码色值扫描 + 全皮肤 WCAG 对比度 + 词典对齐）
│   └── serve.mjs            # 零依赖本地静态预览服务
├── showcase/                # 交互式组件展厅 + 4大软件场景实时演示
│   ├── index.html
│   ├── showcase.css
│   ├── showcase.js
│   ├── favicon.svg          # 图标视觉源：其余栅格图标都按这份几何生成
│   ├── favicon.ico          # 16/32/48 兜底（老客户端 / 书签 / 抓取器）
│   ├── apple-touch-icon.png # iOS / iPadOS 添加到主屏
│   ├── icon-192.png · icon-512.png · icon-maskable-512.png
│   ├── manifest.webmanifest # PWA 安装 / 主屏图标清单
│   └── og.png               # 1200×630 链接预览卡（og:image / twitter:image）
├── deploy/xiaozhai/
│   └── 90-ui.conf           # ui.xiaozhai.dev 的 nginx vhost（mf01 演示分发层）
├── tools/
│   ├── deploy-xiaozhai.ps1  # 发布到 https://ui.xiaozhai.dev（打包 → scp → 原子替换 → reload → 验证）
│   └── gen-icons.ps1        # 图标 / 分享卡生成器（GDI+，零依赖）
└── LICENSE                  # MIT
```

> **图标族怎么维护**：`showcase/favicon.svg` 是唯一视觉源，`favicon.ico`、`apple-touch-icon.png`、
> `icon-192/512.png`、`icon-maskable-512.png`、`og.png` 全部由 `tools/gen-icons.ps1` 按同一套几何
> （32 网格 / 圆角 7 / X 笔画 3.4 / 强调色 `#FF7A45`）生成 —— 二进制不进「手改」流程。
>
> 改图形只改 SVG，再跑 `pwsh -File tools/gen-icons.ps1` 重生成。`npm run ci` 会校验 manifest 里声明的
> 尺寸和 PNG 实际像素是否一致、maskable 是否存在、`og.png` 是不是 1200×630，改漏一个就红。

---

## 五维正交能力

所有视觉与语言状态均挂载在 `<html>` 属性上，互不干扰、任意组合：

| 维度 | HTML 属性 | 可选值 | 适用场景 |
| --- | --- | --- | --- |
| **明暗主题** | `data-theme` | 默认 `dark` / `light`（JS 支持 `system` 跟随系统） | 昼夜切换，白天模式下各皮肤自动校准至 WCAG AA ≥ 4.5:1 |
| **主题皮肤** | `data-skin` | `amber`（默认） / `jade` / `azure` / `violet` / `crimson` / `slate` / `custom` | 品牌换皮；`slate` 为中性灰，适合视频调色/修图避免干扰画面；`custom` 支持任意 Hex 自动派生色阶与前景色 |
| **信息密度** | `data-density` | `compact` / `default` / `comfortable` | 编辑器 & 视频剪辑用 `compact`；网盘 & 聊天用 `default`；触控/平板用 `comfortable` |
| **动效档位** | `data-motion` | `full`（默认） / `subtle` / `reduced` | 兼顾顺滑微交互与低延迟/无障碍需求，自动尊重系统 `prefers-reduced-motion` |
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

# CI 用的完整门禁 = 设计系统门禁 + 可发布性门禁（资源引用 / JS·JSON 语法 / vhost 约定 / 脚本编码）
npm run ci
```

> 本仓零依赖：克隆下来就能跑，没有 `npm install` 这一步。CI 里有一条「确认仍是零依赖」的检查，
> 谁加了依赖会直接失败，避免门禁在流水线上静默失效。

---

## 发布与 CI/CD（<https://ui.xiaozhai.dev>）

线上展厅是**纯静态托管**，无构建步骤：`css/`、`js/`、`locales/`、`tokens/`、`showcase/` 原样下发。
所以「构建」只是打包，「发布」= 换目录 + reload。

### 自动发布：推送即上线

```bash
git push origin main        # 就这样，剩下的交给 Actions
```

`.github/workflows/deploy.yml` 依次执行：

1. **门禁**：`npm run verify` + `node scripts/ci-check.mjs`（不绿不发布）
2. **打包**：白名单目录 + `README/LICENSE` + `.build-info`（commit / 时间 / 触发者 / run 链接）+ vhost + 远端部署脚本
3. **传输**：`tar.gz` 通过 SSH stdin 直推 mf01（专用密钥，`restrict` + `command=` 锁死到部署入口）
4. **落地**（`tools/deploy/deploy.sh`）：包内容校验 → 原子 rename 换目录（旧目录留作 `ui.prev`）→ vhost 内容比对（没变就不碰）→ `nginx -t` → `reload` → 本机 6 项冒烟（含 `.build-info` commit 比对）
5. **公网断言**：`/` 必须 302 到 `https://ui.xiaozhai.dev/showcase/`（且不许出现内网端口 `:8088`）、跟随跳转 200、关键资源 200、线上 `.build-info` 的 commit 必须等于本次提交

任何一步失败都会**整体回滚**（站点目录 + vhost 一起还原并 reload），不会留下「文件换了但没生效」的中间态。

`.github/workflows/ci.yml` 则在每次推送 / PR 上单独跑门禁，不做部署。

### 手动发布 / 演练 / 回滚

```powershell
# 本机当前工作副本直接发（含未提交改动，.build-info 会标 -dirty）
./tools/deploy-xiaozhai.ps1
# 被执行策略拦截时：powershell -ExecutionPolicy Bypass -File tools/deploy-xiaozhai.ps1

# 只演练：门禁 + 打包 + 远端解包校验，线上目录不动
./tools/deploy-xiaozhai.ps1 -DryRun
# 外网走香港公网入口（不经 WireGuard）
./tools/deploy-xiaozhai.ps1 -SshHost mf01-frp

# 只换静态文件，不动 vhost
./tools/deploy-xiaozhai.ps1 -SkipConf
```

GitHub 上也能手动触发：Actions → **Deploy** → Run workflow（勾 `dry_run` 只演练）。
重发历史版本用 Actions 的 **Re-run**，不要 revert 提交。

回滚（远端）：

```bash
# 回到上一个版本（发布过程中每个版本都会留一份 ui.prev）
mv ~/zhai-demo/nginx/html/ui.prev ~/zhai-demo/nginx/html/ui \
  && docker exec zhai-demo-router nginx -s reload
```

### 一次性配置（换机 / 换密钥时照做）

GitHub 仓库 secrets（Settings → Secrets and variables → Actions）：

| Secret | 值 |
| --- | --- |
| `DEPLOY_HOST` | `190.92.241.251`（香港 frp 公网 SSH 入口） |
| `DEPLOY_PORT` | `22023` |
| `DEPLOY_USER` | `boyce` |
| `DEPLOY_SSH_KEY` | CI 专用私钥（`ssh-keygen -t ed25519`，无口令，只放这里） |
| `DEPLOY_KNOWN_HOSTS` | `ssh-keyscan -p 22023 190.92.241.251` 的输出（固定 host key，防中间人） |

mf01 侧（把 CI 公钥加进**公网入口的独立白名单**，自动带 `restrict` + `command=` 限制）：

```bash
# 1) 更新部署入口 stub
scp tools/deploy/xui-deploy.server mf01:/tmp/xui-deploy
ssh mf01 "sudo XUI_STUB_SRC=/tmp/xui-deploy bash -s" < tools/deploy/install-server.sh

# 2) 授权 CI 公钥（签名：ssh mf01 "sudo XUI_PUBKEY='$(cat ci_deploy.pub)' bash -s" < ...）
ssh mf01 "sudo XUI_PUBKEY='ssh-ed25519 AAAA...' bash -s" < tools/deploy/install-server.sh

# 3) 撤销（换密钥时先撤再授；XUI_REVOKE=1）
ssh mf01 "sudo XUI_REVOKE=1 XUI_PUBKEY='ssh-ed25519 AAAA...' bash -s" < tools/deploy/install-server.sh
```

> 公网入口跑的是独立 sshd 实例（`/etc/ssh/sshd_tunnel_config`），密钥白名单是
> `/etc/ssh/tunnel_keys/<user>`，与内网 `~/.ssh/authorized_keys` 互不影响 —— 撤销 CI
> 不会影响本人 `ssh mf01`，CI 密钥泄漏也开不了 shell，只能触发部署入口。

### 链路与文件

链路：Cloudflare DNS（`*` 泛解析）→ 香港 nginx → frps 隧道 → mf01 的 `zhai-demo-router`（按 `Host` 分发）→
`~/zhai-demo/nginx/html/ui/`；vhost 为 [`deploy/xiaozhai/90-ui.conf`](deploy/xiaozhai/90-ui.conf)。
新增一级子域无需改 DNS / 证书 / 隧道，只需本仓的 vhost 与一次 reload。

| 项 | 位置 |
| --- | --- |
| 站点根 | `mf01:~/zhai-demo/nginx/html/ui/`（容器内 `/usr/share/nginx/html/ui`） |
| 上一版本 | `mf01:~/zhai-demo/nginx/html/ui.prev`（回滚用） |
| vhost | `mf01:~/zhai-demo/nginx/conf.d/90-ui.conf`（本仓 `deploy/xiaozhai/90-ui.conf` 为唯一源） |
| 部署入口 | `mf01:~/bin/xui-deploy`（stub，只接受 `deploy` / `dry-run`） |
| 部署逻辑 | `tools/deploy/deploy.sh`（随包下发，本地与 CI 共用同一份） |
| 溯源 | <https://ui.xiaozhai.dev/.build-info> — commit / 构建时间 / 发布者 / run 链接 |
| 缓存 | 全站 `no-cache`（文件名无内容哈希，发布即覆盖） |
| `SSH` 入口 | 内网 `ssh mf01`（WireGuard `10.13.13.4`）· 公网 `ssh mf01-frp`（`190.92.241.251:22023`） |

> 运维档案（链路、排障、回归清单）见私有仓 `qcloud/xiaozhai-dev/`。
