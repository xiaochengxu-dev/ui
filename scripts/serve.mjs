#!/usr/bin/env node
/* ==========================================================================
 * scripts/serve.mjs —— 零依赖本地静态预览服务
 *
 * 本地要尽量贴近线上，否则「本地很快、线上很慢」这类问题只能上线才发现。
 * 所以这里与 deploy/xiaozhai/90-ui.conf 保持同一套口径：
 *   - 文本资源 gzip（带 Vary: Accept-Encoding），和线上 nginx 的 gzip 对齐；
 *   - css/js 引用自动追加 ?v=dev-<hash>，带版本的资源回 immutable 长缓存，
 *     和线上「版本化 + 长缓存」对齐（HTML 仍然 no-store，改文件即刷新）；
 *   - 构建号按站点文件 mtime+size 派生 dev-<hash>，与线上 <commit>@<builtAt> 同角色；
 *   - showcase/sw.js 里的 __BUILD_ID__ 也注入同一个 dev 构建号，
 *     这样本地也能验证「SW 缓存名随版本换」的行为。
 * ========================================================================== */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.PORT || 4178);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

/* 能被 gzip 的 Content-Type（与线上 gzip_types 对齐） */
const COMPRESSIBLE = /^(?:text\/|application\/(?:javascript|json|manifest\+json)|image\/svg\+xml)/;
const GZIP_MIN_BYTES = 256;

const IMMUTABLE = "public, max-age=31536000, immutable";

/* ---------------------------------------------------------------------------
 * 本地构建号：按站点文件的 mtime + 大小派生 dev-<hash>。
 * 改任何一行 css/js/locales/showcase 文件，id 就变，页面里的 js/build.js
 * 轮询到这里发现 id 变了就自己刷新 —— 本地调试不用手点刷新。
 * ------------------------------------------------------------------------- */
const BUILD_DIRS = ["css", "js", "locales", "tokens", "showcase"];

function walk(dir, acc) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else if (entry.isFile()) acc.push(full);
  }
  return acc;
}

function devBuildId() {
  const hash = crypto.createHash("sha256");
  const files = BUILD_DIRS.flatMap((d) => walk(path.join(ROOT, d), [])).sort();
  for (const f of files) {
    const st = fs.statSync(f);
    hash.update(`${path.relative(ROOT, f)}\u0000${st.size}\u0000${st.mtimeMs}\n`);
  }
  return `dev-${hash.digest("hex").slice(0, 7)}`;
}

const BUILD_META = /(<meta\s+name="build-id"\s+content=")[^"]*(")/i;
const SW_BUILD_ID = /__BUILD_ID__/g;

function injectBuildId(html, id) {
  return html.replace(BUILD_META, `$1${id}$2`);
}

/* css/js 引用追加 ?v=<id>：先抹掉已有的版本号，保证重复执行不会叠加 */
function versionAssets(html, id) {
  return html
    .replace(/((?:src|href)="[^"]*\.(?:css|js))\?v=[^"]*"/g, '$1"')
    .replace(/((?:src|href)="[^"]*\.(?:css|js))"/g, `$1?v=${id}"`);
}

function send(req, res, { status = 200, type, body, cacheControl }) {
  const headers = {
    "Content-Type": type,
    "Cache-Control": cacheControl,
    "Vary": "Accept-Encoding",
  };
  let payload = body;
  const accept = String(req.headers["accept-encoding"] || "");
  if (payload.length >= GZIP_MIN_BYTES && COMPRESSIBLE.test(type) && /\bgzip\b/i.test(accept)) {
    /* 与线上 nginx gzip_comp_level 6 对齐：6 已经贴着收益拐点，9 只多 CPU */
    payload = zlib.gzipSync(payload, { level: 6 });
    headers["Content-Encoding"] = "gzip";
  }
  headers["Content-Length"] = payload.length;
  res.writeHead(status, headers);
  res.end(payload);
}

const server = http.createServer((req, res) => {
  const rawUrl = req.url || "/";
  const urlPath = rawUrl.split("?")[0];
  const query = rawUrl.includes("?") ? rawUrl.slice(rawUrl.indexOf("?")) : "";
  const versioned = new URLSearchParams(query).has("v");
  const assetCache = versioned ? IMMUTABLE : "no-cache";

  if (urlPath === "/" || urlPath === "/showcase") {
    res.writeHead(302, { Location: "/showcase/" + query });
    res.end();
    return;
  }

  // 与线上 vhost 同一口径：根路径的 /favicon.ico 是探测请求，不是缺文件
  if (urlPath === "/favicon.ico") {
    res.writeHead(301, { Location: "/showcase/favicon.ico" });
    res.end();
    return;
  }

  // 与线上 /build.json 同一份 JSON：js/build.js 靠它判断「发布端换没换版本」。
  // 字段与工作区其它站点同一套 schema（唯一真源是发布出来的 build.json）：
  //   { buildId, commit, commitShort, builtAt, repo }
  // 本地没有可溯源的 commit，用全 0 占位；buildId 才是本地判版本用的那个字段。
  if (urlPath === "/build.json") {
    const body = JSON.stringify({
      buildId: devBuildId(),
      commit: "0".repeat(40),
      commitShort: "0".repeat(7),
      builtAt: new Date().toISOString().replace(/\.\d+Z$/, "Z"),
      repo: "xiaochengxu-dev/ui",
    });
    res.writeHead(200, { "Content-Type": MIME[".json"], "Cache-Control": "no-store" });
    res.end(body);
    return;
  }

  const full = path.resolve(ROOT, "." + urlPath);

  if (!full.startsWith(ROOT)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  let target = full;
  if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
    target = path.join(target, "index.html");
  }

  if (!fs.existsSync(target)) {
    res.writeHead(404);
    res.end("Not Found");
    return;
  }

  const ext = path.extname(target).toLowerCase();

  if (ext === ".html") {
    // 本地一律不缓存 HTML：刷新拿到的必须是磁盘上最新的那份
    const id = devBuildId();
    const html = versionAssets(injectBuildId(fs.readFileSync(target, "utf8"), id), id);
    send(req, res, { type: MIME[".html"], body: Buffer.from(html, "utf8"), cacheControl: "no-store" });
    return;
  }

  // Service Worker：注入同一个 dev 构建号 → 缓存名随文件改动而换，行为与线上一致
  if (target.endsWith(path.join("showcase", "sw.js"))) {
    const js = fs.readFileSync(target, "utf8").replace(SW_BUILD_ID, devBuildId());
    send(req, res, { type: MIME[".js"], body: Buffer.from(js, "utf8"), cacheControl: "no-cache" });
    return;
  }

  send(req, res, {
    type: MIME[ext] || "application/octet-stream",
    body: fs.readFileSync(target),
    cacheControl: assetCache,
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`XUI Showcase running at http://127.0.0.1:${PORT}/`);
  console.log(`build-id: ${devBuildId()}（改 css/js/showcase 后页面会自动刷新）`);
  console.log("缓存口径：HTML no-store；带 ?v= 的资源 immutable；gzip 已开（与线上对齐）");
});
