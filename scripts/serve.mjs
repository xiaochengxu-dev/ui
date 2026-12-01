#!/usr/bin/env node
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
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

const BUILD_META = /(<meta\s+name="xui-build-id"\s+content=")[^"]*(")/i;

function injectBuildId(html, id) {
  return html.replace(BUILD_META, `$1${id}$2`);
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  const query = (req.url || "").includes("?") ? (req.url || "").slice((req.url || "").indexOf("?")) : "";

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

  // 与线上 /.build-info 同一份 JSON：js/build.js 靠它判断「发布端换没换版本」
  if (urlPath === "/.build-info") {
    const body = JSON.stringify({
      site: `http://127.0.0.1:${PORT}/`,
      repo: "local",
      commit: "dev",
      id: devBuildId(),
      builtAt: new Date().toISOString(),
      deployer: process.env.USERNAME || process.env.USER || "local",
      source: "scripts/serve.mjs",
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

  // 本地一律不缓存：刷新拿到的必须是磁盘上最新的那份
  if (ext === ".html") {
    const html = injectBuildId(fs.readFileSync(target, "utf8"), devBuildId());
    res.writeHead(200, { "Content-Type": MIME[".html"], "Cache-Control": "no-store" });
    res.end(html);
    return;
  }

  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": "no-cache" });
  fs.createReadStream(target).pipe(res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`XUI Showcase running at http://127.0.0.1:${PORT}/`);
  console.log(`build-id: ${devBuildId()}（改 css/js/showcase 后页面会自动刷新）`);
});
