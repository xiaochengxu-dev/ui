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

console.log(`\nSummary: ${checks - errors}/${checks} checks passed.`);
if (errors > 0) process.exit(1);
