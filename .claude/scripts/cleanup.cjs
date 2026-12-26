#!/usr/bin/env node
'use strict';
// Removes residue that harness runs and finished feature branches leave behind, so it does not pile up.
//   node .claude/scripts/cleanup.cjs [--all] [--dry] [--quiet] [--tmp-only] [--system-tmp]
//                                    [--report] [--worktrees] [--docker]
//
// OWNERSHIP RULE: automatic runs delete ONLY what the harness itself created:
//   - .claude/tmp/ : private temp dir every harness-launched command uses (see _lib.cjs run()/scopedEnv()),
//     so browser profiles and compile caches of tests land here, not in the shared OS temp.
//   - git-ignored repo output: test-results/, playwright-report/, .ts-node/, ...
//   - git worktrees, ONLY with --worktrees (see below).
//   - docker leftovers, ONLY with --docker (see below).
//   The shared OS temp (%TEMP%) is NEVER touched unless you pass --system-tmp (manual one-off sweep).
//
// Runs automatically (--quiet, age-based, --tmp-only except at ENDED) from start-feature, verify (every
// test run, pass or fail), mark-ended and write-handoff. Automatic runs skip the worktree and docker stages.
// Default: only items older than MAX_AGE_MIN (a process running now keeps its files).
// --all        : ignore age (use after you stopped every dev server you started).
// --dry        : list what would go, delete nothing.
// --quiet      : one summary line only if something was removed.
// --tmp-only   : keep repo reports (test-results, playwright-report): a failed run's traces are evidence.
// --system-tmp : ALSO sweep the shared OS temp for known tool residue (ts-node, Playwright profiles).
//                Manual only: it cannot tell your other apps' files from harness ones.
// --report     : dry run of EVERYTHING, worktrees and docker included: prints the size of each thing that could be
//                freed and deletes nothing. Use this first.
// --worktrees  : also remove git worktrees that are clean (no modified or untracked files; ignored files are
//                fine) AND whose HEAD is already contained in origin/dev, origin/main or origin/master.
//                Never --force. Junctions and symlinks inside a worktree (a linked node_modules) are removed as
//                links only; their targets, e.g. the main checkout's node_modules, are never followed.
//                Worktree branches are kept. Refs come from the last fetch: this script does not fetch.
// --docker     : also remove leftovers of compose stacks whose project name starts with a prefix listed in
//                .claude/cleanup.json ("dockerProjectPrefixes", empty by default = touch nothing). Only when the
//                project has no running container and its newest timestamp is older than 2 h. Removes its
//                containers (no -f, no -v), its named volumes (anonymous volumes are never touched) and its
//                locally built images (no -f). Never runs prune commands. If docker is unavailable: SKIPPED.
// Without --worktrees / --docker, both stages only report (REMOVABLE lines and a reclaimable total).
// Always exits 0: cleanup must never block the flow.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { REPO_ROOT, TMP_DIR, CLAUDE_DIR } = require('./_lib.cjs');

const MAX_AGE_MIN = 30;
const DOCKER_MIN_IDLE_MIN = 120;
const BASE_REFS = ['origin/dev', 'origin/main', 'origin/master'];
// Known tool residue in the OS temp (only with --system-tmp).
const SYSTEM_PATTERNS = [/^\.ts-node/, /^ts-node-dev-/, /^playwright_chromiumdev_profile-/, /^playwright-artifacts-/, /^playwright-transform-cache/];
// Repo-local generated output. Removed ONLY when git ignores it (never touches tracked/user files).
const LOCAL_CANDIDATES = ['.ts-node', 'test-results', 'playwright-report', 'blob-report', '.scannerwork'];
// Anonymous docker volumes are named by a 64-hex id: they are never removed.
const ANONYMOUS_VOLUME = /^[0-9a-f]{64}$/;
const COMPOSE_LABEL = 'label=com.docker.compose.project=';

const mb = (bytes) => (bytes / 1048576).toFixed(1);

// Size of a path without following links (a junction counts as its own entry, never as its target).
function sizeOf(p) {
  try {
    const st = fs.lstatSync(p);
    if (!st.isDirectory()) return st.size;
    let total = 0;
    for (const e of fs.readdirSync(p)) total += sizeOf(path.join(p, e));
    return total;
  } catch {
    return 0;
  }
}

// A junction or symlink is removed as a link. Windows directory junctions only accept rmdir.
function removeLink(p) {
  try {
    fs.unlinkSync(p);
  } catch {
    fs.rmdirSync(p);
  }
}

// Recursive delete that never follows links: a linked directory loses its link, never its target.
function removeTree(p) {
  const st = fs.lstatSync(p);
  if (st.isSymbolicLink()) return removeLink(p);
  if (st.isDirectory()) {
    for (const e of fs.readdirSync(p)) removeTree(path.join(p, e));
    fs.rmdirSync(p);
    return undefined;
  }
  return fs.unlinkSync(p);
}

// Unlinks every link inside a tree (never descends into one). Run before `git worktree remove`.
function unlinkLinks(dir) {
  for (const e of fs.readdirSync(dir)) {
    const p = path.join(dir, e);
    const st = fs.lstatSync(p);
    if (st.isSymbolicLink()) removeLink(p);
    else if (st.isDirectory()) unlinkLinks(p);
  }
}

function git(cwd, args) {
  return spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
}

// Parses `git worktree list --porcelain`. The first entry is always the main checkout.
function listWorktrees(repo) {
  const res = git(repo, ['worktree', 'list', '--porcelain']);
  if (res.status !== 0) return [];
  const out = [];
  let cur = null;
  for (const line of res.stdout.split(/\r?\n/)) {
    if (line.startsWith('worktree ')) {
      cur = { path: line.slice(9), head: '', branch: '', locked: false, prunable: false, bare: false };
      out.push(cur);
    } else if (!cur) {
      continue;
    } else if (line.startsWith('HEAD ')) {
      cur.head = line.slice(5);
    } else if (line.startsWith('branch ')) {
      cur.branch = line.slice(7).replace(/^refs\/heads\//, '');
    } else if (line === 'bare') {
      cur.bare = true;
    } else if (line === 'locked' || line.startsWith('locked ')) {
      cur.locked = true;
    } else if (line.startsWith('prunable')) {
      cur.prunable = true;
    }
  }
  return out.map((w, i) => ({ ...w, main: i === 0 }));
}

// Decides, per linked worktree, REMOVE or KEEP with a reason. Read-only.
function planWorktrees(repo) {
  const refs = BASE_REFS.filter((r) => git(repo, ['rev-parse', '--verify', '-q', r]).status === 0);
  return listWorktrees(repo)
    .filter((w) => !w.main)
    .map((w) => {
      const item = { path: w.path, branch: w.branch, size: 0, action: 'KEEP', why: '' };
      const keep = (why) => {
        item.why = why;
        return item;
      };
      if (!fs.existsSync(w.path)) return keep('directory missing (git worktree prune clears it)');
      item.size = sizeOf(w.path);
      if (w.bare) return keep('bare');
      if (w.locked) return keep('locked');
      if (!w.head) return keep('no HEAD');
      const status = git(w.path, ['status', '--porcelain', '--untracked-files=all']);
      if (status.status !== 0) return keep('git status failed');
      const changes = status.stdout.split(/\r?\n/).filter(Boolean).length;
      if (changes) return keep(`${changes} modified or untracked file(s)`);
      const merged = refs.filter((ref) => git(repo, ['merge-base', '--is-ancestor', w.head, ref]).status === 0);
      if (!merged.length) return keep(`HEAD not in ${refs.length ? refs.join(', ') : 'any base ref (none found)'}`);
      item.action = 'REMOVE';
      item.why = `HEAD already in ${merged.join(', ')}`;
      return item;
    });
}

// Removes one worktree: unlinks its links first, then `git worktree remove` without --force.
function removeWorktree(repo, wt) {
  try {
    unlinkLinks(wt);
  } catch (e) {
    return { ok: false, error: `link cleanup failed: ${e.code || e.message}` };
  }
  const res = git(repo, ['worktree', 'remove', wt]);
  return res.status === 0 ? { ok: true } : { ok: false, error: (res.stderr || '').trim() || 'git worktree remove failed' };
}

// Reads .claude/cleanup.json. Empty prefixes are dropped: an empty prefix would match every project.
function readConfig(claudeDir = CLAUDE_DIR) {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(claudeDir, 'cleanup.json'), 'utf8'));
    const prefixes = Array.isArray(cfg.dockerProjectPrefixes) ? cfg.dockerProjectPrefixes : [];
    return { dockerProjectPrefixes: prefixes.filter((p) => typeof p === 'string' && p.length > 0) };
  } catch {
    return { dockerProjectPrefixes: [] };
  }
}

// Default docker runner: the real CLI. status is null when docker cannot be started.
function dockerRunner(args) {
  const res = spawnSync('docker', args, { encoding: 'utf8' });
  return { status: res.status, stdout: res.stdout || '', stderr: res.stderr || '' };
}

// Docker timestamps carry nanoseconds; Date.parse wants at most milliseconds.
const toMs = (s) => Date.parse(String(s).trim().replace(/(\.\d{3})\d+/, '$1'));

// Plans one compose project. Read-only (only ps/inspect/ls calls).
function planProject(name, run, nowMs) {
  const p = { name, containers: [], volumes: [], images: [], sizeBytes: 0, action: 'KEEP', why: '' };
  const keep = (why) => {
    p.why = why;
    return p;
  };
  const lines = (args) => {
    const r = run(args);
    if (r.status !== 0) return null;
    return r.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  };
  const label = `${COMPOSE_LABEL}${name}`;

  const ids = lines(['ps', '-aq', '--no-trunc', '--filter', label]);
  if (ids === null) return keep('docker ps failed');
  const vols = lines(['volume', 'ls', '-q', '--filter', label]);
  if (vols === null) return keep('docker volume ls failed');
  const imgs = [...new Set(lines(['images', '-q', '--no-trunc', '--filter', label]) || [])];
  p.containers = ids;
  p.volumes = vols.filter((v) => !ANONYMOUS_VOLUME.test(v));
  p.images = imgs;
  if (!p.containers.length && !p.volumes.length && !p.images.length) return keep('nothing left');

  const stamps = [];
  if (ids.length) {
    const info = lines(['inspect', '--format', '{{.State.Running}}|{{.Created}}|{{.State.FinishedAt}}', ...ids]);
    if (!info) return keep('docker inspect failed');
    if (info.some((l) => l.startsWith('true|'))) return keep('a container is running');
    for (const l of info) stamps.push(...l.split('|').slice(1));
  }
  if (p.volumes.length) {
    const created = lines(['volume', 'inspect', '--format', '{{.CreatedAt}}', ...p.volumes]);
    if (created) stamps.push(...created);
  }
  if (p.images.length) {
    const info = lines(['image', 'inspect', '--format', '{{.Created}}|{{.Size}}', ...p.images]);
    if (info) {
      for (const l of info) {
        const [created, size] = l.split('|');
        stamps.push(created);
        p.sizeBytes += Number(size) || 0;
      }
    }
  }
  const times = stamps.map(toMs).filter(Number.isFinite);
  if (!times.length) return keep('no timestamps, kept');
  const idleMin = Math.round((nowMs - Math.max(...times)) / 60000);
  if (idleMin < DOCKER_MIN_IDLE_MIN) return keep(`last activity ${idleMin} min ago (< ${DOCKER_MIN_IDLE_MIN / 60} h)`);
  p.action = 'REMOVE';
  p.why = `idle ${idleMin} min, no running container`;
  return p;
}

// Plans docker leftovers for the configured prefixes. Read-only.
// status: NOT CONFIGURED (no prefixes: no docker call at all) | SKIPPED (docker unusable) | OK.
function planDocker(prefixes, run = dockerRunner, nowMs = Date.now()) {
  if (!prefixes.length) return { status: 'NOT CONFIGURED', reason: 'dockerProjectPrefixes is empty in .claude/cleanup.json', projects: [] };
  if (run(['version', '--format', '{{.Server.Version}}']).status !== 0) return { status: 'SKIPPED', reason: 'docker unavailable', projects: [] };
  const ls = run(['compose', 'ls', '--all', '--format', 'json']);
  if (ls.status !== 0) return { status: 'SKIPPED', reason: 'docker compose ls failed', projects: [] };
  let entries;
  try {
    entries = JSON.parse(ls.stdout || '[]');
  } catch {
    return { status: 'SKIPPED', reason: 'could not parse docker compose ls output', projects: [] };
  }
  const names = entries
    .map((e) => e.Name)
    .filter((n) => typeof n === 'string' && prefixes.some((pre) => n.startsWith(pre)));
  return { status: 'OK', reason: '', projects: names.map((n) => planProject(n, run, nowMs)) };
}

// Removes one planned project, in dependency order. Never -f, never -v, never prune.
function removeDockerProject(run, p) {
  const calls = [];
  if (p.containers.length) calls.push(run(['rm', ...p.containers]));
  if (p.volumes.length) calls.push(run(['volume', 'rm', ...p.volumes]));
  if (p.images.length) calls.push(run(['rmi', ...p.images]));
  const failed = calls.find((r) => r.status !== 0);
  return failed ? { ok: false, error: (failed.stderr || '').trim() || 'docker rm / volume rm / rmi failed' } : { ok: true };
}

function main(argv = process.argv.slice(2)) {
  const has = (f) => argv.includes(f);
  const report = has('--report');
  const dry = has('--dry') || report;
  const quiet = has('--quiet') && !report;
  const tmpOnly = has('--tmp-only');
  const all = has('--all');
  const systemTmp = has('--system-tmp');
  const wantWorktrees = has('--worktrees');
  const wantDocker = has('--docker');

  let freed = 0; // bytes freed (or that would be freed in dry mode)
  let removed = 0;
  let reclaimable = 0; // bytes a --worktrees / --docker run would free
  const say = (msg) => { if (!quiet) console.log(msg); };

  const now = Date.now();
  function drop(p, why) {
    const size = sizeOf(p);
    if (!dry) {
      try {
        removeTree(p);
      } catch (e) {
        say(`SKIP ${p}: ${e.code || e.message}`);
        return;
      }
    }
    freed += size;
    removed += 1;
    say(`${dry ? 'WOULD REMOVE' : 'REMOVED'} ${p} (${why})`);
  }

  function sweepDir(dir, patterns, label) {
    let names;
    try { names = fs.readdirSync(dir); } catch { return; }
    for (const name of names) {
      if (patterns && !patterns.some((re) => re.test(name))) continue;
      const full = path.join(dir, name);
      let age;
      try { age = (now - fs.statSync(full).mtimeMs) / 60000; } catch { continue; }
      if (all || age >= MAX_AGE_MIN) drop(full, all ? label : `${label}, ${Math.round(age)} min old`);
    }
  }

  // 1. Harness-owned private temp (everything inside belongs to us).
  sweepDir(TMP_DIR, null, 'harness tmp');

  // 2. Shared OS temp: only on explicit request.
  if (systemTmp) sweepDir(os.tmpdir(), SYSTEM_PATTERNS, 'system tmp');

  // 3. Repo-local generated output, only if git-ignored.
  const gitIgnored = (rel) => spawnSync('git', ['check-ignore', '-q', rel], { cwd: REPO_ROOT }).status === 0;
  for (const rel of tmpOnly ? [] : LOCAL_CANDIDATES) {
    const full = path.join(REPO_ROOT, rel);
    if (!fs.existsSync(full)) continue;
    if (!gitIgnored(rel + (fs.statSync(full).isDirectory() ? '/' : ''))) {
      say(`KEEP ${rel} (not git-ignored: may be tracked or user-owned)`);
      continue;
    }
    drop(full, 'repo-local, git-ignored');
  }

  // 4. Git worktrees. Automatic (--quiet) runs skip the stage unless --worktrees asks for it.
  if (!quiet || wantWorktrees) {
    for (const w of planWorktrees(REPO_ROOT)) {
      if (w.action === 'KEEP') {
        say(`KEEP worktree ${w.path} (${w.why})`);
        continue;
      }
      if (!wantWorktrees) {
        reclaimable += w.size;
        say(`REMOVABLE worktree ${w.path} [${w.branch}] ${mb(w.size)} MB (${w.why}); needs --worktrees`);
        continue;
      }
      if (dry) {
        freed += w.size;
        removed += 1;
        say(`WOULD REMOVE worktree ${w.path} [${w.branch}] ${mb(w.size)} MB (${w.why})`);
        continue;
      }
      const res = removeWorktree(REPO_ROOT, w.path);
      if (res.ok) {
        freed += w.size;
        removed += 1;
        say(`REMOVED worktree ${w.path} [${w.branch}] ${mb(w.size)} MB (${w.why})`);
      } else {
        say(`SKIP worktree ${w.path}: ${res.error}`);
      }
    }
  }

  // 5. Docker leftovers of configured compose stacks. Automatic runs skip the stage unless --docker asks for it.
  if (!quiet || wantDocker) {
    const plan = planDocker(readConfig().dockerProjectPrefixes);
    if (plan.status !== 'OK') {
      say(`docker: ${plan.status}${plan.reason ? ` (${plan.reason})` : ''}`);
    } else {
      for (const p of plan.projects) {
        if (p.action === 'KEEP') {
          say(`KEEP docker project ${p.name} (${p.why})`);
          continue;
        }
        const what = `${p.containers.length} container(s), ${p.volumes.length} named volume(s), ${p.images.length} image(s), ${mb(p.sizeBytes)} MB images`;
        if (!wantDocker) {
          reclaimable += p.sizeBytes;
          say(`REMOVABLE docker project ${p.name}: ${what} (${p.why}); needs --docker`);
          continue;
        }
        if (dry) {
          freed += p.sizeBytes;
          removed += 1;
          say(`WOULD REMOVE docker project ${p.name}: ${what} (${p.why})`);
          continue;
        }
        const res = removeDockerProject(dockerRunner, p);
        if (res.ok) {
          freed += p.sizeBytes;
          removed += 1;
          say(`REMOVED docker project ${p.name}: ${what} (${p.why})`);
        } else {
          say(`SKIP docker project ${p.name}: ${res.error}`);
        }
      }
    }
  }

  // Dangling worktree metadata (a worktree dir deleted by hand leaves a stale entry).
  if (!dry) spawnSync('git', ['worktree', 'prune'], { cwd: REPO_ROOT });

  if (!quiet || removed > 0) {
    const extra = reclaimable > 0 && !quiet ? `; ${mb(reclaimable)} MB more reclaimable with --worktrees / --docker` : '';
    console.log(`cleanup: ${removed} item(s), ${mb(freed)} MB ${dry ? 'would be ' : ''}freed${extra}`);
  }
}

module.exports = {
  sizeOf,
  removeTree,
  listWorktrees,
  planWorktrees,
  removeWorktree,
  readConfig,
  planDocker,
  removeDockerProject,
};

if (require.main === module) {
  main();
  process.exit(0);
}
