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

- `css/tokens.css` 定义全部 CSS 变量（暗色默认 / 白天 / 6 套皮肤 / 3 密度 / 3 动效档）。
- `tokens/tokens.json` 是机器可读副本，门禁用它算 WCAG 对比度。
- **两者要一起改**。`components.css` 里只消费 `var()`；写死色值会被 `verify.mjs` 直接挡下。

## 下游

`netdisk/web/vendor/xui/` 是按 commit 原样复制的副本，带 `VENDOR.json` 记录 commit 与文件清单。
改了 `css/`、`js/`、`locales/` 的公共部分，下游要按同一组文件重新复制并更新 `commit` 字段——
所以公共组件的改动是跨仓变更，别在 showcase 里「先看着能跑」就发。
