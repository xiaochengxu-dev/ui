#!/usr/bin/env node
/* ==========================================================================
 * XUI CI Gate（零依赖）—— 发布前必须全绿的补充门禁
 *
 * verify.mjs 管的是「设计系统正确性」（token 完整性 / 零硬编码色值 / WCAG / 词典对齐）；
 * 本脚本管的是「这次提交能不能安全发出去」：
 *   1. 发布白名单里的必需文件都在（打包漏文件 = 线上白屏）
 *   2. showcase 里引用的本地静态资源真实存在（相对路径写错 = 线上 404）
 *   3. 所有 JSON 能被解析、所有 JS 能过语法检查（静态站没有构建步骤，语法错会直发线上）
 *   4. nginx vhost 的关键约定没被改坏（absolute_redirect off 等，见 deploy/xiaozhai/90-ui.conf）
 *   5. 仓库里没有混进构建产物 / 私钥
 *   6. shell 脚本是 LF（CRLF 的 .sh 在 Linux 上直接语法错）
 *   7. .build-info 的字段口径与发布脚本一致
 * ========================================================================== */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let errors = 0;
let checks = 0;

const pass = (m) => { checks++; console.log(`  [PASS] ${m}`); };
const fail = (m) => { checks++; errors++; console.error(`  [FAIL] ${m}`); };
const rel = (p) => path.relative(ROOT, p).split(path.sep).join("/");

console.log("\n=== XUI CI Gate ===\n");

/* 1. 发布白名单必需文件 ---------------------------------------------------- */
const required = [
  "css/xui.css",
  "css/tokens.css",
  "css/components.css",
  "js/xui.js",
  "js/theme.js",
  "js/i18n.js",
  "js/build.js",
  "locales/zh-CN.json",
  "locales/en-US.json",
  "tokens/tokens.json",
  "showcase/index.html",
  "showcase/showcase.js",
  "showcase/showcase.css",
  // 图标族：缺任何一个，标签页 / 主屏 / 链接预览就退回默认图标或空白
  "showcase/favicon.svg",
  "showcase/favicon.ico",
  "showcase/apple-touch-icon.png",
  "showcase/manifest.webmanifest",
  "showcase/og.png",
  "showcase/icon-192.png",
  "showcase/icon-512.png",
  "showcase/icon-maskable-512.png",
  "README.md",
  "LICENSE",
];
const missing = required.filter((f) => !fs.existsSync(path.join(ROOT, f)));
if (missing.length) fail(`发布必需文件缺失：${missing.join(", ")}`);
else pass(`发布必需文件齐全（${required.length} 项）`);

/* 2. showcase 引用的本地资源存在 ------------------------------------------- */
{
  const html = fs.readFileSync(path.join(ROOT, "showcase", "index.html"), "utf8");
  const refs = new Set();
  for (const m of html.matchAll(/(?:src|href)\s*=\s*"([^"]+)"/gi)) {
    const u = m[1].trim();
    if (!u || /^(https?:)?\/\//i.test(u) || u.startsWith("#") || u.startsWith("data:") || u.startsWith("mailto:")) continue;
    refs.add(u.split("?")[0].split("#")[0]);
  }
  const broken = [...refs].filter((u) => !fs.existsSync(path.join(ROOT, "showcase", u.replace(/^\.?\//, ""))));
  if (broken.length) fail(`showcase/index.html 引用了不存在的本地资源：${broken.join(", ")}`);
  else pass(`showcase/index.html 引用的 ${refs.size} 个本地资源都存在`);
}

/* 2b. 图标族与 manifest 自洽 ---------------------------------------------- */
{
  const pngSize = (rel) => {
    const buf = fs.readFileSync(path.join(ROOT, rel));
    if (buf.length <= 24 || buf.toString("hex", 0, 8) !== "89504e470d0a1a0a") return null;
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  };

  const manifestRel = "showcase/manifest.webmanifest";
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, manifestRel), "utf8"));
  const icons = manifest.icons || [];
  const bad = [];

  for (const icon of icons) {
    const rel = `showcase/${icon.src}`;
    if (!fs.existsSync(path.join(ROOT, rel))) { bad.push(`${icon.src} 不存在`); continue; }
    const dim = pngSize(rel);
    if (!dim) { bad.push(`${icon.src} 不是 PNG`); continue; }
    if (`${dim.w}x${dim.h}` !== icon.sizes) bad.push(`${icon.src} 实际 ${dim.w}x${dim.h}，manifest 声明 ${icon.sizes}`);
  }
  if (!icons.some((i) => String(i.purpose || "").includes("maskable"))) {
    bad.push("缺少 maskable 图标（Android 会把图标裁成缺角的灰底方块）");
  }
  if (!manifest.start_url || !manifest.scope) bad.push("manifest 缺 start_url / scope");

  // 分享卡：1200x630 是各平台链接预览的统一比例，歪了会被裁切
  const og = pngSize("showcase/og.png");
  if (!og) bad.push("showcase/og.png 不是有效 PNG");
  else if (og.w !== 1200 || og.h !== 630) bad.push(`showcase/og.png 是 ${og.w}x${og.h}，应为 1200x630`);

  if (bad.length) fail(`图标族 / manifest 不自洽：${bad.join("; ")}`);
  else pass(`图标族自洽（manifest ${icons.length} 个图标 + og ${og.w}x${og.h}）`);
}

/* 3. JSON 可解析 + JS 语法 ------------------------------------------------- */
{
  const jsonFiles = [
    "tokens/tokens.json",
    "showcase/manifest.webmanifest",
    ...fs.readdirSync(path.join(ROOT, "locales")).filter((f) => f.endsWith(".json")).map((f) => `locales/${f}`),
    "package.json",
  ];
  const badJson = [];
  for (const f of jsonFiles) {
    try { JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8")); } catch (e) { badJson.push(`${f}（${e.message}）`); }
  }
  if (badJson.length) fail(`JSON 解析失败：${badJson.join("; ")}`);
  else pass(`JSON 全部可解析（${jsonFiles.length} 个）`);
}
{
  const jsFiles = [];
  for (const dir of ["js", "scripts"]) {
    for (const f of fs.readdirSync(path.join(ROOT, dir))) {
      if (!/\.(m?js)$/.test(f)) continue;
      jsFiles.push(`${dir}/${f}`);
    }
  }
  if (fs.existsSync(path.join(ROOT, "showcase", "showcase.js"))) jsFiles.push("showcase/showcase.js");
  const bad = [];
  for (const f of jsFiles) {
    try {
      // 静态站无构建：语法错会直接发到线上，这里必须拦住
      execFileSync(process.execPath, ["--check", path.join(ROOT, f)], { stdio: "pipe" });
    } catch (e) {
      bad.push(`${f}（${String(e.stderr || e.message).split("\n")[0]}）`);
    }
  }
  if (bad.length) fail(`JS 语法检查失败：${bad.join("; ")}`);
  else pass(`JS 语法检查通过（${jsFiles.length} 个文件）`);
}

/* 4. nginx vhost 关键约定 -------------------------------------------------- */
{
  const confPath = "deploy/xiaozhai/90-ui.conf";
  if (!fs.existsSync(path.join(ROOT, confPath))) {
    fail(`缺少 vhost：${confPath}`);
  } else {
    const conf = fs.readFileSync(path.join(ROOT, confPath), "utf8");
    const rules = [
      [/server_name\s+ui\.xiaozhai\.dev\s*;/, "server_name ui.xiaozhai.dev"],
      [/listen\s+127\.0\.0\.1:8088\s*;/, "只监听回环 127.0.0.1:8088"],
      [/absolute_redirect\s+off\s*;/, "absolute_redirect off（否则 302 会带内网端口 8088）"],
      [/root\s+\/usr\/share\/nginx\/html\/ui\s*;/, "root /usr/share/nginx/html/ui"],
      [/location\s+=\s+\/\.build-info/, "/.build-info 溯源入口"],
      [/location\s+=\s+\/favicon\.ico[\s\S]{0,200}?return\s+301\s+\/showcase\/favicon\.ico/, "/favicon.ico 兜底到 /showcase/favicon.ico"],
      [/location\s+=\s+\/showcase\/manifest\.webmanifest\s*\{[^}]*default_type\s+application\/manifest\+json/, "manifest 显式声明 application/manifest+json"],
      [/try_files\s+\$uri\s+\$uri\/\s+=404\s*;/, "静态站不做 SPA 兜底（=404）"],
    ];
    const broken = rules.filter(([re]) => !re.test(conf)).map(([, label]) => label);
    if (broken.length) fail(`${confPath} 关键约定被改动：${broken.join("; ")}`);
    else pass(`${confPath} 关键约定完整（${rules.length} 条）`);

    // 反向门禁：server 里出现 types { } 会整块替换 http 层的 MIME 表，
    // css/js/json 会一起被打成 application/octet-stream —— 这个改法必须拦住。
    // 先剥掉注释再判，别被「不要写 types { }」这类说明文字误伤。
    const confCode = conf.replace(/#[^\n]*/g, "");
    if (/\btypes\s*\{/.test(confCode)) fail(`${confPath} 出现了 types { }：会替换 http 层 MIME 表，所有静态资源类型都会错`);
    else pass(`${confPath} 没有 types { } 覆盖全局 MIME`);
  }
}

/* 5. 仓库卫生：别把产物 / 私钥提交进来 ------------------------------------ */
{
  const junk = [
    ".build-info",
    "node_modules",
    ".tmp",
    ".tmp-shots",
    "site.tar.gz",
  ].filter((f) => fs.existsSync(path.join(ROOT, f)) && fs.lstatSync(path.join(ROOT, f)).isFile());
  const strayKeys = [];
  for (const dir of [".", "tools", "scripts", "deploy"]) {
    const abs = path.join(ROOT, dir);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) continue;
    for (const f of fs.readdirSync(abs)) {
      if (/^(id_[a-z0-9]+|.*_ed25519|.*\.pem)$/i.test(f) && !f.endsWith(".pub")) strayKeys.push(rel(path.join(abs, f)));
    }
  }
  if (junk.length) fail(`仓库里混进了构建产物：${junk.join(", ")}`);
  if (strayKeys.length) fail(`仓库里疑似有私钥文件：${strayKeys.join(", ")}`);
  if (!junk.length && !strayKeys.length) pass("仓库卫生 OK（无构建产物 / 无私钥）");
}

/* 6. 脚本编码：shell 必须 LF 且无 BOM，PowerShell 必须有 BOM ------------------ */
{
  const walk = (dir, acc) => {
    for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(p, acc);
      else if (/\.(sh|server|ps1)$/.test(entry.name)) acc.push(p);
    }
    return acc;
  };
  const scripts = ["tools", "scripts", "deploy"].filter((d) => fs.existsSync(path.join(ROOT, d))).flatMap((d) => walk(d, []));

  const sh = scripts.filter((f) => !f.endsWith(".ps1"));
  const ps = scripts.filter((f) => f.endsWith(".ps1"));
  const badSh = [];
  const badPs = [];

  for (const f of sh) {
    const buf = fs.readFileSync(path.join(ROOT, f));
    const hasBom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
    const crlf = buf.includes("\r\n");
    if (hasBom) badSh.push(`${rel(f)}（带 BOM，BOM 会顶掉 #! 行导致不可执行）`);
    else if (crlf) badSh.push(`${rel(f)}（CRLF，Linux 上会报 $'\\r': command not found）`);
  }
  for (const f of ps) {
    const buf = fs.readFileSync(path.join(ROOT, f));
    const hasBom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
    // Windows PowerShell 5.1 对无 BOM 的 UTF-8 按 ANSI 解码，中文注释/提示会变乱码甚至解析失败
    if (!hasBom) badPs.push(`${rel(f)}（缺 UTF-8 BOM，Windows PowerShell 5.1 下中文会乱码）`);
  }

  if (badSh.length) fail(`shell 脚本编码不合规：${badSh.join("; ")}`);
  else if (sh.length) pass(`shell 脚本均为 LF 且无 BOM（${sh.length} 个）`);
  if (badPs.length) fail(`PowerShell 脚本编码不合规：${badPs.join("; ")}`);
  else if (ps.length) pass(`PowerShell 脚本均带 UTF-8 BOM（${ps.length} 个）`);
}

/* 7. .build-info 字段口径与发布脚本一致 ----------------------------------- */
{
  // 发布入口：webhook 流水线（私有仓 xiaozhai-dev/webhook 的 projects/xiaozhai-ui.sh）
  // 与本地 tools/deploy-xiaozhai.ps1，最终都写同一个 .build-info 并交给 tools/deploy/deploy.sh
  const fields = ["site", "repo", "commit", "builtAt", "deployer", "source"];
  const probes = [
    ["tools/deploy/deploy.sh", /"commit"/],
    ["tools/deploy-xiaozhai.ps1", /"commit"/],
  ];
  const bad = probes.filter(([f, re]) => !re.test(fs.readFileSync(path.join(ROOT, f), "utf8"))).map(([f]) => f);
  if (bad.length) fail(`这些发布入口没有写 .build-info commit 字段：${bad.join(", ")}`);
  else pass(`发布入口都写 .build-info（字段口径：${fields.join(" / ")}）`);
}

/* 8. 构建号 / 自动刷新链路 ------------------------------------------------ */
{
  const html = fs.readFileSync(path.join(ROOT, "showcase", "index.html"), "utf8");
  const deploy = fs.readFileSync(path.join(ROOT, "tools", "deploy", "deploy.sh"), "utf8");
  const serve = fs.readFileSync(path.join(ROOT, "scripts", "serve.mjs"), "utf8");
  const problems = [];

  // 页面：占位符 + 谁消费它。缺一个，页面就永远不知道自己属于哪一版
  if (!/name="xui-build-id"/.test(html)) problems.push('showcase/index.html 缺少 <meta name="xui-build-id"> 占位符');
  if (!/<script[^>]+src="\.\.\/js\/build\.js"/.test(html)) problems.push("showcase/index.html 没有引入 js/build.js");

  // 发布：落地时必须把 <commit>@<builtAt> 注入页面，否则构建号永远是 dev
  if (!/xui-build-id/.test(deploy)) problems.push("tools/deploy/deploy.sh 没有注入页面构建号");
  if (!/BUILD_ID="\$COMMIT/.test(deploy)) problems.push("tools/deploy/deploy.sh 的构建号口径不是 <commit>@<builtAt>");

  // 本地：serve.mjs 要提供同一个端点，否则改文件不会触发自动刷新
  if (!/\/\.build-info/.test(serve)) problems.push("scripts/serve.mjs 没有提供 /.build-info");

  if (problems.length) fail(`自动刷新链路不完整：${problems.join("; ")}`);
  else pass("自动刷新链路完整（页面占位 → deploy.sh 注入 → 页面轮询 /.build-info）");
}

console.log(`\nSummary: ${checks - errors}/${checks} checks passed.`);
if (errors > 0) process.exit(1);
