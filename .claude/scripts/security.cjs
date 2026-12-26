#!/usr/bin/env node
'use strict';
// Security stage of the gate (no dependencies, Node only).
//   1. Secret scan of lines ADDED since the base branch, plus uncommitted and untracked files.
//   2. npm audit (production deps) when package-lock.json exists; high/critical advisories fail
//      unless listed in .claude/security-baseline.json.
// Output never prints a matched secret value, only file:line and the rule name.
// Usage: node .claude/scripts/security.cjs [--update --reason "why"] [--root <dir>]
// Exit 1 only on a real failure. SKIPPED (tool unavailable) exits 0.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const args = process.argv.slice(2);
const argValue = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const UPDATE = args.includes('--update');
const REASON = argValue('--reason') || '';
const ROOT = path.resolve(argValue('--root') || path.join(__dirname, '..', '..'));
const BASELINE_PATH = path.join(ROOT, '.claude', 'security-baseline.json');
const MAX_FILE_BYTES = 1024 * 1024;

const SECRET_RULES = [
  { name: 'private-key', re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY(?: BLOCK)?-----/ },
  { name: 'aws-access-key-id', re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: 'github-token', re: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,})\b/ },
  { name: 'slack-token', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}/ },
  { name: 'google-api-key', re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  {
    name: 'hardcoded-secret',
    re: /\b(?:password|passwd|secret|token|api[_-]?key)["']?\s*[:=]\s*(["'`])([^"'`\s]{12,})\1/i,
    value: 2,
  },
];

// Values that are clearly placeholders, not secrets.
const DUMMY_VALUE = /example|placeholder|dummy|your[_-]|x{4,}|\$\{|\{\{|<|\*{4}/i;
const SKIP_PATH = /(^|\/)(node_modules|dist|build|coverage|__fixtures__|fixtures)\/|(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?)$|\.(example|sample|template)$/i;

const git = (gitArgs) => spawnSync('git', gitArgs, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });

function isGitRepo() {
  const r = git(['rev-parse', '--is-inside-work-tree']);
  return r.status === 0 && r.stdout.trim() === 'true';
}

// Merge-base with the integration branch: origin/dev, else origin/main, else origin/master.
function baseRef() {
  for (const candidate of ['origin/dev', 'origin/main', 'origin/master']) {
    const mb = git(['merge-base', 'HEAD', candidate]);
    if (mb.status === 0 && mb.stdout.trim()) return mb.stdout.trim();
  }
  return null;
}

// Added lines as [{file, line, text}] from the unified diff against the base (committed + working tree).
function addedLinesSinceBase(base) {
  const diff = git(['diff', '--unified=0', '--no-color', '--no-ext-diff', base]);
  if (diff.status !== 0) return [];
  const out = [];
  let file = null;
  let newLine = 0;
  for (const raw of diff.stdout.split(/\r?\n/)) {
    if (raw.startsWith('+++ ')) {
      file = raw.slice(4).replace(/^b\//, '');
      if (file === '/dev/null') file = null;
      continue;
    }
    const hunk = raw.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunk) {
      newLine = Number(hunk[1]);
      continue;
    }
    if (!file || raw.startsWith('+++') || raw.startsWith('---')) continue;
    if (raw.startsWith('+')) {
      out.push({ file, line: newLine, text: raw.slice(1) });
      newLine++;
    }
  }
  return out;
}

// Full content of untracked (not ignored) files, every line counts as added.
function untrackedLines() {
  const list = git(['ls-files', '--others', '--exclude-standard', '-z']);
  if (list.status !== 0) return [];
  const out = [];
  for (const file of list.stdout.split('\0').filter(Boolean)) {
    const abs = path.join(ROOT, file);
    let stat;
    try { stat = fs.statSync(abs); } catch { continue; }
    if (!stat.isFile() || stat.size > MAX_FILE_BYTES) continue;
    const buf = fs.readFileSync(abs);
    if (buf.subarray(0, 8000).includes(0)) continue; // binary
    buf.toString('utf8').split(/\r?\n/).forEach((text, i) => out.push({ file, line: i + 1, text }));
  }
  return out;
}

function scanSecrets() {
  if (!isGitRepo()) return { status: 'SKIPPED', reason: 'not a git repository', findings: [] };
  const base = baseRef();
  const lines = [...(base ? addedLinesSinceBase(base) : []), ...untrackedLines()];
  const seen = new Set();
  const findings = [];
  for (const { file, line, text } of lines) {
    if (SKIP_PATH.test(file)) continue;
    for (const rule of SECRET_RULES) {
      const m = text.match(rule.re);
      if (!m) continue;
      const value = rule.value ? m[rule.value] : m[0];
      if (rule.value && DUMMY_VALUE.test(value)) continue;
      const key = `${file}:${line}:${rule.name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      findings.push({ file, line, rule: rule.name });
    }
  }
  const scope = base ? `since ${base.slice(0, 10)} + uncommitted/untracked` : 'uncommitted/untracked only (no base branch found)';
  return { status: findings.length ? 'FAIL' : 'PASS', scope, findings };
}

// Advisory key stable across runs: "<package>:<advisory id>" (GHSA/CVE number when npm gives one).
function advisoryKeys(audit) {
  const keys = [];
  for (const [name, vuln] of Object.entries(audit.vulnerabilities || {})) {
    if (vuln.severity !== 'high' && vuln.severity !== 'critical') continue;
    const advisories = (vuln.via || []).filter((v) => typeof v === 'object');
    if (!advisories.length) { keys.push({ key: `${name}:${vuln.range || '*'}`, name, severity: vuln.severity }); continue; }
    for (const adv of advisories) {
      const id = adv.url ? adv.url.split('/').pop() : String(adv.source || adv.title || 'unknown');
      keys.push({ key: `${name}:${id}`, name, severity: adv.severity || vuln.severity, title: adv.title || '' });
    }
  }
  return keys;
}

function runAudit() {
  const lock = path.join(ROOT, 'package-lock.json');
  if (!fs.existsSync(lock)) return { status: 'SKIPPED', reason: 'no package-lock.json', keys: [] };
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const r = spawnSync(npm, ['audit', '--omit=dev', '--json'], {
    cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, shell: process.platform === 'win32',
  });
  let json = null;
  try { json = JSON.parse(r.stdout || ''); } catch { json = null; }
  if (!json || json.error || !json.vulnerabilities) {
    const why = (json && json.error && (json.error.summary || json.error.code)) || (r.error && r.error.code) || 'npm audit produced no report';
    return { status: 'SKIPPED', reason: `npm audit unavailable (${why})`, keys: [] };
  }
  return { status: 'OK', keys: advisoryKeys(json) };
}

function readBaseline() {
  if (!fs.existsSync(BASELINE_PATH)) return null;
  return JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
}

function writeBaseline(audit) {
  const data = {
    audit: [...new Set((audit.keys || []).map((k) => k.key))].sort(),
    updated: new Date().toISOString().slice(0, 10),
    reason: REASON,
  };
  fs.mkdirSync(path.dirname(BASELINE_PATH), { recursive: true });
  fs.writeFileSync(BASELINE_PATH, JSON.stringify(data, null, 2) + '\n');
  return data;
}

function main() {
  let failed = false;
  const lines = [];

  const secrets = scanSecrets();
  if (secrets.status === 'SKIPPED') {
    lines.push(`[secrets] SKIPPED: ${secrets.reason}`);
  } else {
    lines.push(`[secrets] ${secrets.status} (${secrets.scope})`);
    for (const f of secrets.findings) lines.push(`  SECRET ${f.file}:${f.line} rule=${f.rule}`);
    if (secrets.findings.length) failed = true;
  }

  const audit = runAudit();
  if (audit.status === 'SKIPPED') {
    lines.push(`[audit] SKIPPED: ${audit.reason}`);
  } else {
    const baseline = readBaseline();
    if (UPDATE || !baseline) {
      const data = writeBaseline(audit);
      lines.push(`[audit] WARN: wrote ${path.relative(ROOT, BASELINE_PATH)} with ${data.audit.length} accepted advisories (${UPDATE ? 'updated' : 'created'}); commit it`);
    } else {
      const accepted = new Set(baseline.audit || []);
      const fresh = audit.keys.filter((k) => !accepted.has(k.key));
      if (fresh.length) {
        failed = true;
        lines.push(`[audit] FAIL: ${fresh.length} high/critical advisories not in baseline`);
        for (const k of fresh) lines.push(`  ADVISORY ${k.name} severity=${k.severity}${k.title ? ` (${k.title})` : ''}`);
      } else {
        lines.push(`[audit] PASS (${audit.keys.length} high/critical, all in baseline)`);
      }
    }
  }

  console.log('=== security ===');
  console.log(lines.join('\n'));
  console.log(failed ? 'FAIL: security' : 'PASS: security');
  process.exitCode = failed ? 1 : 0;
}

if (require.main === module) main();

module.exports = { SECRET_RULES, DUMMY_VALUE, SKIP_PATH, advisoryKeys, scanSecrets, addedLinesSinceBase };
