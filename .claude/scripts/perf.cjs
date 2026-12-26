#!/usr/bin/env node
'use strict';
// Performance stage of the gate (no dependencies, Node only). Runs after the build.
// Measures the build output (dist/ or build/):
//   - total gzip size of all JS + CSS
//   - images/fonts above OVERSIZE_BYTES
// Compares with .claude/perf-budget.json: fails if JS+CSS gzip grows more than GROWTH_LIMIT,
// or if a new oversized asset appears.
// Usage: node .claude/scripts/perf.cjs [--update --reason "why"] [--root <dir>]
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const args = process.argv.slice(2);
const argValue = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const UPDATE = args.includes('--update');
const REASON = argValue('--reason') || '';
const ROOT = path.resolve(argValue('--root') || path.join(__dirname, '..', '..'));
const BUDGET_PATH = path.join(ROOT, '.claude', 'perf-budget.json');
const BUILD_DIRS = ['dist', 'build'];
const GROWTH_LIMIT = 0.10;
const OVERSIZE_BYTES = 500 * 1024;
const JS_CSS = /\.(?:js|mjs|cjs|css)$/i;
const MEDIA = /\.(?:png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|eot)$/i;

// Build output: "name-HASH.ext" (Vite/webpack) is stored without the hash so new builds do not look like new assets.
function stableKey(relPath) {
  return relPath.replace(/[-.][A-Za-z0-9_-]{8}(?=\.[A-Za-z0-9]+$)/, '');
}

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(abs, out);
    else if (entry.isFile()) out.push(abs);
  }
  return out;
}

function findBuildDir() {
  for (const name of BUILD_DIRS) {
    const dir = path.join(ROOT, name);
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue;
    const files = walk(dir);
    if (files.some((f) => /\.(?:html|css)$/i.test(f))) return dir;
  }
  return null;
}

function measure(buildDir) {
  let gzipJsCss = 0;
  const oversized = [];
  for (const abs of walk(buildDir)) {
    const rel = path.relative(buildDir, abs).split(path.sep).join('/');
    const size = fs.statSync(abs).size;
    if (JS_CSS.test(rel)) {
      gzipJsCss += zlib.gzipSync(fs.readFileSync(abs), { level: 9 }).length;
    } else if (MEDIA.test(rel) && size > OVERSIZE_BYTES) {
      oversized.push({ key: stableKey(rel), bytes: size });
    }
  }
  return { jsCssGzipBytes: gzipJsCss, oversized };
}

function writeBudget(m) {
  const data = {
    jsCssGzipBytes: m.jsCssGzipBytes,
    oversizedAssets: [...new Set(m.oversized.map((o) => o.key))].sort(),
    oversizeThresholdBytes: OVERSIZE_BYTES,
    growthLimitPct: GROWTH_LIMIT * 100,
    updated: new Date().toISOString().slice(0, 10),
    reason: REASON,
  };
  fs.mkdirSync(path.dirname(BUDGET_PATH), { recursive: true });
  fs.writeFileSync(BUDGET_PATH, JSON.stringify(data, null, 2) + '\n');
  return data;
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;

function main() {
  console.log('=== perf ===');
  const buildDir = findBuildDir();
  if (!buildDir) {
    console.log('SKIPPED: no build output with web assets (dist/ or build/)');
    process.exitCode = 0;
    return;
  }
  const m = measure(buildDir);
  const rel = path.relative(ROOT, buildDir) || '.';
  console.log(`[measure] ${rel}: JS+CSS gzip ${kb(m.jsCssGzipBytes)}, oversized media/fonts ${m.oversized.length}`);
  for (const o of m.oversized) console.log(`  OVERSIZED ${o.key} ${kb(o.bytes)}`);

  if (UPDATE || !fs.existsSync(BUDGET_PATH)) {
    const data = writeBudget(m);
    console.log(`WARN: wrote ${path.relative(ROOT, BUDGET_PATH)} (${UPDATE ? 'updated' : 'created baseline'}, JS+CSS ${kb(data.jsCssGzipBytes)}); commit it`);
    console.log('PASS: perf');
    process.exitCode = 0;
    return;
  }

  const budget = JSON.parse(fs.readFileSync(BUDGET_PATH, 'utf8'));
  const problems = [];
  if (budget.jsCssGzipBytes > 0) {
    const growth = (m.jsCssGzipBytes - budget.jsCssGzipBytes) / budget.jsCssGzipBytes;
    const pct = (growth * 100).toFixed(1);
    if (growth > GROWTH_LIMIT) {
      problems.push(`JS+CSS gzip grew ${pct}% (${kb(budget.jsCssGzipBytes)} -> ${kb(m.jsCssGzipBytes)}), limit ${GROWTH_LIMIT * 100}%`);
    } else {
      console.log(`[budget] JS+CSS ${pct}% vs baseline (${kb(budget.jsCssGzipBytes)}), limit ${GROWTH_LIMIT * 100}%`);
    }
  }
  const accepted = new Set(budget.oversizedAssets || []);
  for (const o of m.oversized) {
    if (!accepted.has(o.key)) problems.push(`new oversized asset ${o.key} (${kb(o.bytes)} > ${kb(OVERSIZE_BYTES)})`);
  }

  if (problems.length) {
    for (const p of problems) console.log(`FAIL: ${p}`);
    console.log('FAIL: perf (baseline changes only with --update and a stated --reason)');
    process.exitCode = 1;
  } else {
    console.log('PASS: perf');
    process.exitCode = 0;
  }
}

if (require.main === module) main();

module.exports = { stableKey, measure, findBuildDir, GROWTH_LIMIT, OVERSIZE_BYTES };
