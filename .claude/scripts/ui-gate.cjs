#!/usr/bin/env node
'use strict';
// UI/E2E gate: runs the 09-scouttech-testing scenarios tagged with this product against this branch's
// own demo server, and returns 09's exit code. Deliberately OUTSIDE test.cjs (unit/lint/build/Sonar stay there).
//
// Reuse in another frontend: change only PRODUCT and DEV_COMMAND below.
//
// Usage:  E2E_PORT=5183 node .claude/scripts/ui-gate.cjs
// Env:    E2E_PORT (required)                 port for this session's dev server (5181-5185)
//         SCOUTTECH_TESTING_DIR (optional)    path to 09; default: sibling folder "09-scouttech-testing" of the MAIN clone
//         PARALLEL (optional, default 1)      cucumber workers
// Exit:   09's exit code; 2 for preconditions (no E2E_PORT, 09 missing, dev server did not start).
//
// The server is reused when it already answers on E2E_PORT; otherwise it is started here and only that
// process tree is stopped afterwards. Nothing else is killed.

const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { CLAUDE_DIR, REPO_ROOT, scopedEnv, checkUrl } = require('./_lib.cjs');

const PRODUCT = 'scouttech-ui';
// {port} is replaced with E2E_PORT. Run from the repo root.
const DEV_COMMAND = ['npm', ['run', 'demo', '--', '--port', '{port}', '--strictPort']];
const TESTING_DIR_NAME = '09-scouttech-testing';
const RUNNER = path.join('src', 'main', 'utils', 'cli', 'run-product.cjs');
const SERVER_POLLS = 120; // 120 x 500 ms = up to 60 s for the dev server to answer
const POLL_MS = 500;

function parsePort(value) {
  if (typeof value !== 'string' || !/^\d{2,5}$/.test(value.trim())) return null;
  const port = Number(value.trim());
  return port >= 1 && port <= 65535 ? port : null;
}

// `git rev-parse --git-common-dir` is ".git" in the main clone and an absolute path to the main
// clone's .git from a worktree. The main clone root is its parent folder in both cases.
function mainRepoRoot(repoRoot, gitCommonDir) {
  return path.dirname(path.resolve(repoRoot, gitCommonDir));
}

function resolveTestingDir({ env, mainRoot, exists }) {
  const dir = env.SCOUTTECH_TESTING_DIR
    ? path.resolve(env.SCOUTTECH_TESTING_DIR)
    : path.join(path.dirname(mainRoot), TESTING_DIR_NAME);
  return { dir, found: exists(path.join(dir, RUNNER)) };
}

// Environment for 09's runner: local target, headless, one worker, no card filter (run the whole product).
function buildGateEnv({ env, baseUrl }) {
  const next = { ...env, PRODUCT, ENV: 'local', BASE_URL: baseUrl, HEADLESS: 'true', PARALLEL: env.PARALLEL || '1' };
  delete next.CARD;
  return next;
}

function devCommandArgs(port) {
  return DEV_COMMAND[1].map((arg) => arg.replace('{port}', String(port)));
}

// Injected dependencies keep the flow unit-testable; realDeps() wires the real process/filesystem calls.
async function runGate(deps) {
  const port = parsePort(deps.env.E2E_PORT);
  if (port === null) {
    deps.log('ui-gate: E2E_PORT must be a port number, e.g. E2E_PORT=5183.');
    return 2;
  }

  const mainRoot = mainRepoRoot(deps.repoRoot, deps.gitCommonDir());
  const { dir, found } = resolveTestingDir({ env: deps.env, mainRoot, exists: deps.exists });
  if (!found) {
    deps.log(`ui-gate: 09 (${TESTING_DIR_NAME}) not found at ${dir}. Clone it next to the main clone or set SCOUTTECH_TESTING_DIR.`);
    return 2;
  }

  const baseUrl = `http://127.0.0.1:${port}`;
  let server = null;
  if (await deps.checkUrl(baseUrl)) {
    deps.log(`ui-gate: reusing the dev server already answering on ${baseUrl}.`);
  } else {
    server = deps.startServer(port);
    deps.log(`ui-gate: starting the dev server on ${baseUrl} (pid ${server.pid}).`);
    let ready = false;
    for (let i = 0; i < deps.serverPolls && !ready && server.exitCode === null; i++) {
      await deps.sleep(POLL_MS);
      ready = await deps.checkUrl(baseUrl);
    }
    if (!ready) {
      deps.log(`ui-gate: dev server did not answer on ${baseUrl}. See ${deps.serverLog}.`);
      deps.stopServer(server);
      return 2;
    }
  }

  try {
    deps.log(`ui-gate: running PRODUCT=${PRODUCT} ENV=local against ${baseUrl} in ${dir}.`);
    return await deps.runScenarios(dir, buildGateEnv({ env: deps.env, baseUrl }));
  } finally {
    if (server) deps.stopServer(server);
  }
}

// ---- real wiring (not unit-tested; exercised by the proof runs) ----

function gitCommonDir(repoRoot) {
  const res = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: repoRoot, encoding: 'utf8', shell: true });
  return res.status === 0 && res.stdout.trim() ? res.stdout.trim() : '.git';
}

function startDevServer(port) {
  const [cmd] = DEV_COMMAND;
  const tmp = path.join(CLAUDE_DIR, 'tmp');
  fs.mkdirSync(tmp, { recursive: true });
  const logFd = fs.openSync(path.join(tmp, 'ui-gate-server.log'), 'a');
  const child = spawn(cmd, devCommandArgs(port), {
    cwd: REPO_ROOT,
    shell: true,
    stdio: ['ignore', logFd, logFd],
    detached: process.platform !== 'win32', // own process group on POSIX so the whole tree can be stopped
    env: scopedEnv(process.env),
  });
  child.on('error', () => {});
  return child;
}

// Stops only the process tree started by startDevServer.
function stopDevServer(child) {
  if (child.exitCode !== null) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    try { process.kill(-child.pid, 'SIGTERM'); } catch {}
  }
}

function runScenarios(dir, env) {
  const res = spawnSync(process.execPath, [RUNNER], { cwd: dir, stdio: 'inherit', env: scopedEnv(env) });
  if (res.error) {
    console.log(`ui-gate: cannot start 09 runner: ${res.error.message}`);
    return 1;
  }
  return res.status === null ? 1 : res.status;
}

function realDeps() {
  return {
    env: process.env,
    repoRoot: REPO_ROOT,
    gitCommonDir: () => gitCommonDir(REPO_ROOT),
    exists: (file) => fs.existsSync(file),
    log: (message) => console.log(message),
    checkUrl: (url) => checkUrl(url, 2000),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    startServer: startDevServer,
    stopServer: stopDevServer,
    runScenarios,
    serverPolls: SERVER_POLLS,
    serverLog: path.join(CLAUDE_DIR, 'tmp', 'ui-gate-server.log'),
  };
}

if (require.main === module) {
  runGate(realDeps()).then(
    (code) => process.exit(code),
    (error) => {
      console.log(`ui-gate: ${error.message}`);
      process.exit(1);
    },
  );
}

module.exports = { parsePort, mainRepoRoot, resolveTestingDir, buildGateEnv, devCommandArgs, runGate, PRODUCT };
