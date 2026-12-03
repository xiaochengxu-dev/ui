#!/usr/bin/env node
/* ==========================================================================
 * XUI Zero-Dependency Design System Verifier
 * Checks:
 *   1. Token completeness & zero undefined CSS var() references
 *   2. Zero hardcoded hex colors outside tokens.css
 *   3. WCAG contrast matrix across Dark & Light × all 6 skins
 *   4. Locale key parity across locales/*.json
 * ========================================================================== */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let errors = 0;
let checks = 0;

function pass(msg) {
  checks++;
  console.log(`  [PASS] ${msg}`);
}

function fail(msg) {
  checks++;
  errors++;
  console.error(`  [FAIL] ${msg}`);
}

function hexToRgb(hex) {
  const s = hex.replace("#", "");
  return {
    r: parseInt(s.slice(0, 2), 16),
    g: parseInt(s.slice(2, 4), 16),
    b: parseInt(s.slice(4, 6), 16),
  };
}

function luminance({ r, g, b }) {
  const f = (c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrast(hexA, hexB) {
  const l1 = luminance(hexToRgb(hexA));
  const l2 = luminance(hexToRgb(hexB));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

console.log("\n=== XUI Design System Verification ===\n");

/* 1. Extract defined CSS variables from tokens.css */
const tokensCss = fs.readFileSync(path.join(ROOT, "css", "tokens.css"), "utf8");
const definedVars = new Set([...tokensCss.matchAll(/(--[a-z0-9-]+)\s*:/gi)].map((m) => m[1]));
pass(`Loaded ${definedVars.size} CSS custom properties from css/tokens.css`);

/* 2. Check undefined vars & hardcoded hex colors in non-token CSS files */
const cssFiles = [
  "css/reset.css",
  "css/motion.css",
  "css/layout.css",
  "css/components.css",
  "css/responsive.css",
  "showcase/showcase.css",
];
const localRuntimeVars = new Set(["--depth"]);

for (const file of cssFiles) {
  const full = path.join(ROOT, file);
  const src = fs.readFileSync(full, "utf8");
  const stripped = src.replace(/\/\*[\s\S]*?\*\//g, "");

  // Undefined vars
  const missing = [];
  for (const m of stripped.matchAll(/var\(\s*(--[a-z0-9-]+)/gi)) {
    const v = m[1];
    if (!definedVars.has(v) && !localRuntimeVars.has(v)) missing.push(v);
  }
  if (missing.length) fail(`${file} references undefined tokens: ${[...new Set(missing)].join(", ")}`);
  else pass(`${file} — all var() references resolve to tokens.css`);

  // Hardcoded hex colors
  const hexes = [...stripped.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0]);
  if (hexes.length) fail(`${file} contains hardcoded hex colors: ${hexes.join(", ")}`);
  else pass(`${file} — zero hardcoded hex colors`);
}

/* 3. WCAG Contrast Matrix from tokens/tokens.json */
const tokensJson = JSON.parse(fs.readFileSync(path.join(ROOT, "tokens", "tokens.json"), "utf8"));
for (const themeName of ["dark", "light"]) {
  const t = tokensJson.themes[themeName];
  const pairs = [
    ["text-1 on bg-base", t.text["1"].$value, t.bg.base.$value, 7.0],
    ["text-1 on bg-elev-1", t.text["1"].$value, t.bg.elev1.$value, 7.0],
    ["text-2 on bg-elev-1", t.text["2"].$value, t.bg.elev1.$value, 4.5],
    ["text-3 on bg-elev-1", t.text["3"].$value, t.bg.elev1.$value, 3.5],
  ];
  for (const [label, fg, bg, minRatio] of pairs) {
    const ratio = contrast(fg, bg);
    if (ratio >= minRatio) pass(`[${themeName}] ${label}: ${ratio.toFixed(2)}:1 (>= ${minRatio})`);
    else fail(`[${themeName}] ${label}: ${ratio.toFixed(2)}:1 (< ${minRatio})`);
  }

  for (const [skinId, skin] of Object.entries(tokensJson.skins)) {
    const s = skin[themeName];
    const btnRatio = contrast(s.onAccent, s.accent);
    const uiRatio = contrast(s.accent, t.bg.elev1.$value);
    if (btnRatio >= 4.5 && uiRatio >= 3.5) {
      pass(`[${themeName}/${skinId}] on-accent ${btnRatio.toFixed(2)}:1 | accent-on-surface ${uiRatio.toFixed(2)}:1`);
    } else {
      fail(`[${themeName}/${skinId}] contrast too low — on-accent ${btnRatio.toFixed(2)}:1, accent-on-surface ${uiRatio.toFixed(2)}:1`);
    }
  }
}

/* 4. Locale Parity */
const zh = JSON.parse(fs.readFileSync(path.join(ROOT, "locales", "zh-CN.json"), "utf8"));
const en = JSON.parse(fs.readFileSync(path.join(ROOT, "locales", "en-US.json"), "utf8"));
const zhKeys = Object.keys(zh).sort();
const enKeys = Object.keys(en).sort();
const missingInEn = zhKeys.filter((k) => !(k in en));
const missingInZh = enKeys.filter((k) => !(k in zh));
if (missingInEn.length || missingInZh.length) {
  fail(`Locale mismatch — missing in en-US: [${missingInEn}], missing in zh-CN: [${missingInZh}]`);
} else {
  pass(`Locale parity OK (${zhKeys.length} keys in zh-CN & en-US)`);
}

/* ==========================================================================
 * 5. Motion & Interaction Rules
 *    R-MOTION-01  exit <= enter
 *    R-MOTION-02  repeatable interaction <= 500ms
 *    R-MOTION-03  reduced-motion fallback must exist
 *    R-FOCUS-02   focus rings may not be box-shadow-only
 *    Composited    @keyframes may only animate transform / opacity / clip-path
 * ========================================================================== */

function extractBlock(src, selectorRegex) {
  const m = src.match(selectorRegex);
  if (!m) return null;
  const start = src.indexOf("{", m.index);
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") {
      depth--;
      if (depth === 0) return src.slice(start + 1, i);
    }
  }
  return null;
}

function toMs(value) {
  const m = String(value).trim().match(/^([\d.]+)\s*(ms|s)$/);
  if (!m) return NaN;
  return m[2] === "s" ? parseFloat(m[1]) * 1000 : parseFloat(m[1]);
}

function durationTokens(block) {
  const out = {};
  if (!block) return out;
  for (const m of block.matchAll(/--d-([a-z0-9-]+)\s*:\s*([^;]+);/g)) out[m[1]] = toMs(m[2]);
  return out;
}

const rootBlock = extractBlock(tokensCss, /:root\s*\{/);
const subtleBlock = extractBlock(tokensCss, /:root\[data-motion="subtle"\]\s*\{/);
const baseDur = durationTokens(rootBlock);
const subtleDur = durationTokens(subtleBlock);

if (isNaN(baseDur.exit)) {
  fail("tokens.css is missing --d-exit (overlay leave duration)");
} else if (baseDur.exit > baseDur.base) {
  fail(`R-MOTION-01 — --d-exit (${baseDur.exit}ms) must be <= --d-base (${baseDur.base}ms)`);
} else {
  pass(`R-MOTION-01 — exit ${baseDur.exit}ms <= enter ${baseDur.base}ms`);
}

if (isNaN(subtleDur.exit)) fail('tokens.css [data-motion="subtle"] is missing --d-exit');
else if (subtleDur.exit > subtleDur.base) fail(`R-MOTION-01 [subtle] — --d-exit (${subtleDur.exit}ms) > --d-base (${subtleDur.base}ms)`);
else pass(`R-MOTION-01 [subtle] — exit ${subtleDur.exit}ms <= enter ${subtleDur.base}ms`);

// 循环/状态动效不受「交互 ≤ 500ms」约束：它们是氛围或加载反馈，
// 但要能被档位控制（spinner / 不确定进度 / 脉动 / 骨架扫光各有 token）。
const LOOP_TOKENS = ["skeleton", "spin", "indeterminate", "pulse"];
const slowTokens = Object.entries(baseDur).filter(([k, v]) => !LOOP_TOKENS.includes(k) && v > 500);
if (slowTokens.length) fail(`R-MOTION-02 — repeatable motion over 500ms: ${slowTokens.map(([k, v]) => `--d-${k}=${v}ms`).join(", ")}`);
else pass(`R-MOTION-02 — all interaction tokens <= 500ms (loop tokens exempt: ${LOOP_TOKENS.join("/")})`);

const motionCss = fs.readFileSync(path.join(ROOT, "css", "motion.css"), "utf8");
const reducedBlocks = [
  extractBlock(motionCss, /:root\[data-motion="none"\]\s*\*/),
  extractBlock(motionCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{/),
];
const reducedOk = reducedBlocks.every(
  // 「中和动效」有两种等价写法：把时长压到近零，或直接 `animation/transition: none`。
  // 后者更彻底（不留一帧假动画），但必须同样带 !important 才能盖住组件级声明。
  (b) =>
    b &&
    /!important/.test(b) &&
    ((/animation-duration/.test(b) && /transition-duration/.test(b)) ||
      (/animation:\s*none/.test(b) && /transition:\s*none/.test(b)))
);
if (reducedOk) pass("R-MOTION-03 — reduced-motion fallback neutralizes animation & transition durations");
else fail("R-MOTION-03 — motion.css must disable animation/transition durations for both data-motion=reduced and prefers-reduced-motion");

const FORBIDDEN_KEYFRAME_PROPS = [
  "width", "height", "top", "left", "right", "bottom",
  "margin", "padding", "background-position", "box-shadow", "font-size",
];

for (const file of cssFiles) {
  const src = fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

  // Composited-only keyframes
  const offenders = [];
  const re = /@keyframes\s+([\w-]+)\s*\{/g;
  let km;
  while ((km = re.exec(src))) {
    const start = src.indexOf("{", km.index);
    let depth = 0;
    let end = start;
    for (let i = start; i < src.length; i++) {
      if (src[i] === "{") depth++;
      else if (src[i] === "}") { depth--; if (depth === 0) { end = i; break; } }
    }
    const body = src.slice(start + 1, end);
    for (const prop of FORBIDDEN_KEYFRAME_PROPS) {
      if (new RegExp(`(^|[;{\\s])${prop}\\s*:`, "m").test(body)) offenders.push(`@keyframes ${km[1]} animates ${prop}`);
    }
  }
  if (offenders.length) fail(`${file} — non-composited keyframes: ${offenders.join("; ")}`);
  else pass(`${file} — keyframes animate composited properties only`);

  // Focus rings must not rely on box-shadow alone (lost under forced-colors)
  const shadowOnly = [];
  for (const rm of src.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = rm[1].trim();
    const decls = rm[2];
    if (!/:focus(?:-visible|-within)?/.test(selector)) continue;
    if (!/box-shadow\s*:\s*0\s+0\s+0/.test(decls)) continue;
    // `outline: none` does not count — the ring must be a real outline value.
    if (/outline\s*:\s*(?!none\b|0\b)/.test(decls)) continue;
    shadowOnly.push(selector.replace(/\s+/g, " "));
  }
  if (shadowOnly.length) fail(`${file} — R-FOCUS-02 box-shadow-only focus ring: ${shadowOnly.join(" | ")}`);
  else pass(`${file} — focus rings keep a real outline`);
}

console.log(`\nSummary: ${checks - errors}/${checks} checks passed.`);
if (errors > 0) process.exit(1);
