#!/usr/bin/env node
/* ==========================================================================
 * scripts/bench.mjs —— 零依赖页面加载基准（实施前后对比用）
 *
 * 为什么需要它：本仓门禁管的是"正确性"，没人量化"快不快"。这个脚本把
 * 「一次冷访问要几个请求、多少字节、几层串行 RTT、重复访问还要不要回源」
 * 变成可复现的数字，改前改后各跑一次就能对比，不靠感觉。
 *
 * 用法：
 *   node scripts/bench.mjs                          # 自动起本地服务(:4199)测一遍
 *   node scripts/bench.mjs --url https://ui.xiaochengxu.dev   # 测线上
 *   node scripts/bench.mjs --json .tmp/after.json --label after
 *   node scripts/bench.mjs --compare .tmp/before.json .tmp/after.json
 *
 * 口径说明（刻意选"可解释"而不是"好看"）：
 *   - bytes.raw  = 解压后的字节（真实内容量）
 *   - bytes.wire = 实际过线的字节（含 Content-Encoding），压缩开关直接体现在这里
 *   - cssDepth   = 样式表的最深串行层数；@import 会让第 2 层必须等第 1 层回来
 *   - repeatLoad = 重复访问时"还必须发出去的请求数"（HTML 也要算），
 *                  由每个响应的 Cache-Control 推导：no-cache/no-store/max-age=0 → 要回源，
 *                  max-age>0 或 immutable → 命中本地缓存，0 请求
 * ========================================================================== */

import http from "node:http";
import https from "node:https";
import zlib from "node:zlib";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_PORT = 4199;
const RUNS = 3;

/* ---------- 极简请求（精确统计过线字节，不自动解压） ---------- */
function request(url, extraHeaders) {
  const u = new URL(url);
  const lib = u.protocol === "https:" ? https : http;
  const headers = Object.assign(
    { "Accept-Encoding": "gzip", "Cache-Control": "no-cache" },
    extraHeaders || {}
  );
  return new Promise((resolve, reject) => {
    const req = lib.request(
      { protocol: u.protocol, hostname: u.hostname, port: u.port, path: u.pathname + u.search, method: "GET", headers },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const wire = Buffer.concat(chunks);
          let raw = wire;
          let encoding = String(res.headers["content-encoding"] || "");
          try {
            if (/gzip/i.test(encoding)) raw = zlib.gunzipSync(wire);
            else if (/br/i.test(encoding)) raw = zlib.brotliDecompressSync(wire);
          } catch { /* 解不开就按原样算 */ }
          resolve({ status: res.statusCode, headers: res.headers, wire: wire.length, raw, encoding });
        });
      }
    );
    req.setTimeout(15000, () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.end();
  });
}

/* ---------- 本地服务（--url 不传时自己起一个，用完杀掉） ---------- */
async function startLocalServer(port) {
  const child = spawn(process.execPath, [path.join(ROOT, "scripts", "serve.mjs")], {
    env: Object.assign({}, process.env, { PORT: String(port) }),
    stdio: "ignore",
    cwd: ROOT,
  });
  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 10000;
  for (;;) {
    if (Date.now() > deadline) {
      try { child.kill(); } catch { /* ignore */ }
      throw new Error("本地服务 10s 内没起来（scripts/serve.mjs）");
    }
    try {
      await request(base + "/showcase/", {});
      return { base, stop: () => { try { child.kill(); } catch { /* ignore */ } } };
    } catch {
      await new Promise((r) => setTimeout(r, 120));
    }
  }
}

/* ---------- 从 HTML 里抽子资源 ---------- */
function extractRefs(html) {
  const stylesheets = [];
  const scripts = [];
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/rel\s*=\s*["']?stylesheet/i.test(tag)) continue;
    const href = /href\s*=\s*["']([^"']+)["']/i.exec(tag);
    if (href) stylesheets.push(href[1]);
  }
  for (const m of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
    scripts.push(m[1]);
  }
  return { stylesheets, scripts };
}

function resolveAgainst(pageUrl, href) {
  return new URL(href, pageUrl).toString();
}

/* ---------- @import 递归（算出串行层数 + 隐藏请求） ---------- */
async function walkImports(cssUrl, depth, seen, out) {
  const res = await request(cssUrl);
  const css = res.raw.toString("utf8");
  for (const m of css.matchAll(/@import\s+(?:url\()?["']?([^"')\s;]+)["']?\)?[^;]*;/gi)) {
    const url = resolveAgainst(cssUrl, m[1]);
    if (seen.has(url)) continue;
    seen.add(url);
    out.push({ url, depth: depth + 1 });
    await walkImports(url, depth + 1, seen, out);
  }
}

/* ---------- 缓存口径：这个响应重复访问时还要不要发请求 ---------- */
function needsRevalidate(cacheControl) {
  const cc = String(cacheControl || "").toLowerCase();
  if (!cc) return true;
  if (cc.includes("no-store") || cc.includes("no-cache")) return true;
  const m = /max-age\s*=\s*(\d+)/.exec(cc);
  if (m && Number(m[1]) > 0) return false;
  if (cc.includes("immutable")) return false;
  return true;
}

/* ---------- 一次完整测量 ---------- */
async function measure({ base, label }) {
  const pageUrl = base + "/showcase/";

  const first = await request(pageUrl);
  const html = first.raw.toString("utf8");
  const { stylesheets, scripts } = extractRefs(html);

  const resources = [];
  const seenCss = new Set();
  let cssDepth = 0;

  for (const href of stylesheets) {
    const url = resolveAgainst(pageUrl, href);
    const r = await request(url);
    resources.push({ url, kind: "css", raw: r.raw.length, wire: r.wire, encoding: r.encoding, cc: r.headers["cache-control"], ct: r.headers["content-type"], status: r.status });
    cssDepth = Math.max(cssDepth, 1);
    if (seenCss.has(url)) continue;
    seenCss.add(url);
    const nested = [];
    await walkImports(url, 1, seenCss, nested);
    for (const n of nested) {
      const nr = await request(n.url);
      resources.push({ url: n.url, kind: "css-import", raw: nr.raw.length, wire: nr.wire, encoding: nr.encoding, cc: nr.headers["cache-control"], status: nr.status });
      cssDepth = Math.max(cssDepth, n.depth);
    }
  }

  for (const src of scripts) {
    const url = resolveAgainst(pageUrl, src);
    const r = await request(url);
    resources.push({ url, kind: "js", raw: r.raw.length, wire: r.wire, encoding: r.encoding, cc: r.headers["cache-control"], status: r.status });
  }

  /* 冷加载墙钟：并发拉全部子资源，取中位数（本地噪声大，只用于看趋势） */
  const timings = [];
  for (let i = 0; i < RUNS; i++) {
    const t0 = process.hrtime.bigint();
    const page = await request(pageUrl);
    const h = page.raw.toString("utf8");
    const refs = extractRefs(h);
    await Promise.all(
      [...refs.stylesheets, ...refs.scripts].map((x) => request(resolveAgainst(pageUrl, x)))
    );
    timings.push(Number(process.hrtime.bigint() - t0) / 1e6);
  }
  timings.sort((a, b) => a - b);

  const rawTotal = first.raw.length + resources.reduce((s, r) => s + r.raw, 0);
  const wireTotal = first.wire + resources.reduce((s, r) => s + r.wire, 0);
  const all = [{ url: pageUrl, kind: "html", wire: first.wire, cc: first.headers["cache-control"] }, ...resources];
  const revalidate = all.filter((r) => needsRevalidate(r.cc)).length;

  return {
    label: label || "run",
    base,
    measuredAt: new Date().toISOString(),
    requests: 1 + resources.length,
    stylesheets: stylesheets.length,
    cssImports: resources.filter((r) => r.kind === "css-import").length,
    scripts: scripts.length,
    cssDepth,
    bytes: {
      raw: rawTotal,
      wire: wireTotal,
      ratio: Number((wireTotal / rawTotal).toFixed(3)),
      savedPct: Number((100 - (wireTotal / rawTotal) * 100).toFixed(1)),
    },
    compression: {
      htmlEncoding: first.encoding || "(none)",
      compressedResources: resources.filter((r) => r.encoding).length + (first.encoding ? 1 : 0),
    },
    repeatLoad: {
      total: all.length,
      revalidate,
      fromCache: all.length - revalidate,
    },
    coldLoadMs: Number(timings[1].toFixed(1)),
    headers: {
      server: first.headers["server"] || "",
      htmlContentType: first.headers["content-type"] || "",
      cssContentType: ((resources.find((r) => r.kind === "css") || {}).ct) || "",
      altSvc: first.headers["alt-svc"] || "(none)",
      htmlCacheControl: first.headers["cache-control"] || "",
      vary: first.headers["vary"] || "",
    },
    resources,
  };
}

/* ---------- 对比输出 ---------- */
function compare(aPath, bPath) {
  const a = JSON.parse(fs.readFileSync(aPath, "utf8"));
  const b = JSON.parse(fs.readFileSync(bPath, "utf8"));
  const rows = [
    ["请求数", a.requests, b.requests],
    ["样式表串行层数（cssDepth）", a.cssDepth, b.cssDepth],
    ["明文总量 raw", `${(a.bytes.raw / 1024).toFixed(1)} KB`, `${(b.bytes.raw / 1024).toFixed(1)} KB`],
    ["过线总量 wire", `${(a.bytes.wire / 1024).toFixed(1)} KB`, `${(b.bytes.wire / 1024).toFixed(1)} KB`],
    ["压缩率", `${a.bytes.savedPct}%`, `${b.bytes.savedPct}%`],
    ["压缩生效资源数", a.compression.compressedResources, b.compression.compressedResources],
    ["重复访问要回源的请求", `${a.repeatLoad.revalidate}/${a.repeatLoad.total}`, `${b.repeatLoad.revalidate}/${b.repeatLoad.total}`],
    ["冷加载墙钟（本地中位数）", `${a.coldLoadMs} ms`, `${b.coldLoadMs} ms`],
    ["HTML Content-Type", a.headers.htmlContentType, b.headers.htmlContentType],
    ["CSS Content-Type", a.headers.cssContentType, b.headers.cssContentType],
    ["Alt-Svc (HTTP/3)", a.headers.altSvc, b.headers.altSvc],
  ];
  console.log(`\n| 指标 | 实施前 (${a.label}) | 实施后 (${b.label}) |`);
  console.log("| --- | --- | --- |");
  for (const [k, x, y] of rows) console.log(`| ${k} | ${x} | ${y} |`);
  console.log("");
}

/* ---------- main ---------- */
const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

if (argv.includes("--compare")) {
  const i = argv.indexOf("--compare");
  compare(argv[i + 1], argv[i + 2]);
  process.exit(0);
}

const label = arg("--label", "run");
const jsonOut = arg("--json", "");
const port = Number(arg("--port", DEFAULT_PORT));
const explicitUrl = arg("--url", "");

let server = null;
const base = explicitUrl || (server = await startLocalServer(port)).base;

try {
  const result = await measure({ base, label });
  if (jsonOut) {
    fs.mkdirSync(path.dirname(path.resolve(ROOT, jsonOut)), { recursive: true });
    fs.writeFileSync(path.resolve(ROOT, jsonOut), JSON.stringify(result, null, 2));
  }
  console.log(`\n=== bench · ${label} · ${base} ===`);
  console.log(`请求 ${result.requests} 个（css ${result.stylesheets} + @import ${result.cssImports} + js ${result.scripts}）· cssDepth ${result.cssDepth}`);
  console.log(`明文 ${(result.bytes.raw / 1024).toFixed(1)} KB → 过线 ${(result.bytes.wire / 1024).toFixed(1)} KB（省 ${result.bytes.savedPct}%）· 压缩生效 ${result.compression.compressedResources}/${result.requests}`);
  console.log(`重复访问要回源 ${result.repeatLoad.revalidate}/${result.repeatLoad.total} 个请求`);
  console.log(`冷加载墙钟中位数 ${result.coldLoadMs} ms · HTML 编码 ${result.compression.htmlEncoding}`);
  console.log(`Content-Type: html「${result.headers.htmlContentType}」 css「${result.headers.cssContentType}」`);
  console.log(`Alt-Svc: ${result.headers.altSvc}`);
  if (jsonOut) console.log(`\n已写入 ${jsonOut}`);
} finally {
  if (server) server.stop();
}
