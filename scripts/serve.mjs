#!/usr/bin/env node
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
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
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
  fs.createReadStream(target).pipe(res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`XUI Showcase running at http://127.0.0.1:${PORT}/`);
});
