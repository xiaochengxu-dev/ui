# AGENTS.md · XUI 设计系统

> 打开本仓先读这一页。**公开仓库**：`git push main` = 发布到 <https://ui.xiaochengxu.dev>
> （流水线 `webhook/projects/xiaozhai-ui.sh`——键名里的 `xiaozhai` 是历史名，改它牵动流水线，别顺手改）。
> 组件清单与目录结构见 [README.md](README.md)。

## 提交前跑什么

```powershell
npm run ci      # = node scripts/verify.mjs && node scripts/ci-check.mjs
npm run bench   # 性能基线；改布局 / 虚拟列表 / 动效后跑
```

`verify.mjs` 管设计系统正确性：令牌完整性、**零硬编码色值（`tokens.css` 之外）**、`var()` 引用都能解析、
WCAG 对比度矩阵、词典对齐。`ci-check.mjs` 管能不能安全发出去：发布白名单文件齐、showcase 引用的本地资源存在、
JSON 可解析、JS 过语法、nginx vhost 关键约定没被改坏、仓库里没混进构建产物或私钥、`.sh` 是 LF。

## 令牌是源，别在组件里写死

- `css/tokens.css` 定义全部 CSS 变量（暗色默认 / 白天 / 6 套皮肤 / 3 密度 / 4 动效档）。
- `tokens/tokens.json` 是机器可读副本，门禁用它算 WCAG 对比度。
- **两者要一起改**。`components.css` 里只消费 `var()`；写死色值会被 `verify.mjs` 直接挡下。

## 发布时会被改写的东西（别对着源码找线上的样子）

- **同源 CSS 会在部署期合并**：`build-ui.py` 组装完站点后跑
  `webhook/projects/lib/common.sh` 的 `bundle_same_origin_css`，把 7 个 CSS 合成
  `bundle/css-assets-*.css?v=<buildId>`（合并结果当场带版本号，所以仍是一年 immutable）。
  **改 `css/*.css` 不用管这件事**，但看到线上只有一个 `<link>` 时别以为样式丢了。
- **页面资源带 `?v=<buildId>`、manifest 图标也带**：由 `build-ui.py` 注入（图标不版本化的话，
  改图标后已装桌面的图标最多旧 7 天）。**版本身份**是 `/build.json`（`no-store`），
  页面轮询它自动换版（`js/build.js`）。
- **`tools/gen-icons.ps1` 必须是 UTF-8 带 BOM**：它含中文，而本机只有 Windows PowerShell 5.1
  （没有 `pwsh`）——5.1 按 ANSI 读无 BOM 的 UTF-8 会把字符串里的引号吞掉，脚本直接 ParserError，
  也就是「改完 `showcase/favicon.svg` 却重跑不了生成器」。`npm run ci` 里有一条
  「PowerShell 脚本均带 UTF-8 BOM」在守这个；新增本仓 `.ps1` 也要带 BOM（LF 也一样能跑）。

## 下游

`netdisk/web/vendor/xui/` 是按 commit 原样复制的副本，带 `VENDOR.json` 记录 commit 与文件清单。
改了 `css/`、`js/`、`locales/` 的公共部分，下游要按同一组文件重新复制并更新 `commit` 字段——
所以公共组件的改动是跨仓变更，别在 showcase 里「先看着能跑」就发。
