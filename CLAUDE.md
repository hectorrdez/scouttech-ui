# Harness — Workflow

**Repo type:** `frontend`  ← init fills this. Apply only lines tagged with your type. `testing` repos match neither `[frontend]` nor `[backend]` lines (run the generic flow; a "feature" is a test scenario, `test.cjs` runs the suite).

**Scripts are Node** (`.claude/scripts/*.cjs`), run as `node .claude/scripts/<name>.cjs [args]` — same command on Windows/macOS/Linux, no shell-specific wrapper. `.cjs` forces CommonJS regardless of this repo's own `package.json` `"type"` field.

Defines HOW work is done. This is the only flow instruction; read it fully at start.

---

## System files

All under `.claude/` except this `CLAUDE.md` (repo root).

- `features/{n}_{slug}.md` — Feature intent. **Immutable.** Source of truth for feature *content*, not current system state.
- `history.md` — Live task state. **Scripts manage it; never edit by hand.**
- `handoff.md` — Relay scratch state, for resuming mid-feature under a **different agent** (possibly a different CLI). The opposite of the two files above: ephemeral, agent-written, overwritten each leg, deleted by `mark-ended.cjs` when a feature finishes. Header stamped by `write-handoff.cjs`; body sections are yours. Recommend gitignoring it.
- `relay.json` — Cross-CLI + cloud/local relay config (see *Agent relay*). `enabled: false` by default = relay off. `relay.pid` / `relay.state` / `relay.log` / `relay.prompt.txt` / `relay.launch.*` are supervisor runtime files. Gitignore all of them (keep `relay.json`).
- `notes.md` — Project constraints + learnings. Append via `add-note.cjs`.
- `project.md` — Project brief (init interview). Read for general context.
- `endpoints.md` — Endpoint contract. `[backend]` you write it; `[frontend]` read-only copy from the API.
- `DESIGN.md` — `[frontend]` Design system rules. Read before building/changing any UI.
- File tree — regen with `tree.cjs` to navigate. Don't read the whole project to orient.
- `status.html` — Live dashboard reading `history.md` + `features/` (auto-refreshes every 5s); each `ENDED` feature's commit hash links out to the commit on the remote host, when one was recorded. File-serve it (`file://` is blocked by its own fetch guard — serve the project root over http, e.g. `npx serve .` / `python -m http.server`) to watch feature state and read feature content without leaving the browser.

---

## Roles

v1: three roles in **one session**, not subagents.

- **Orchestrator** (main session): picks the feature, drives the flow. **Writes no code.**
- **Dev**: implements the feature.
- **Tester**: runs the test command, reads output.

> Promote Dev/Tester to subagents in `/agents` only when one feature's cycle (implement + test + iterate) starts saturating session context. That's the trigger — not project size.

---

## Playwright E2E architecture

`[frontend]` Keep E2E suites feature/journey-oriented and make UI knowledge reusable. Follow the project's existing Playwright `testDir` and layout; in a new suite, the logical shape is:

```text
e2e/
  components/        # reusable Component Objects, e.g. header.ts, toast.ts
  pages/             # Page Objects composed from component objects
  specs/             # business journeys, e.g. settings.spec.ts
```

- A **Component Object** owns locators and meaningful operations for one shared or complex UI component. Create one for a component reused across pages, or when its interaction is complex enough to repeat. Example: `Header.goToSettings()`.
- A **Page Object** owns navigation and page-specific operations, and composes component objects: `this.header = new Header(page)`. Do not copy header locators into every page object.
- A **spec** states the user journey and asserts its outcome. It calls page/component operations; it does not know CSS selectors, DOM structure, or duplicate setup steps.
- Prefer accessible role/name locators. Use a stable `data-testid` only when an accessible locator is not sufficient. Never use CSS classes, XPath, or implementation-driven selectors.
- Keep objects small and behavior-oriented. No generic `BasePage`, locator passthrough wrappers, inheritance tree, or object for a component used once. Add a Playwright fixture only for setup genuinely shared by multiple specs (such as authenticated state).
- Do not add Cucumber/Gherkin by default. Playwright specs are the executable source of truth. Add Gherkin only when non-engineering stakeholders maintain scenarios or the same scenario must drive multiple platforms.

Choose the cheapest automated proof that covers the change. Add or update an E2E test for a critical journey, real navigation, permissions, integration, or interaction across components. Test isolated logic, visual variants, and component states at the unit/component layer instead of manufacturing an E2E test for every small feature.

---

## Flow

1. Confirm Node is available: run `node --version`. If missing/not found, tell the user the harness scripts require Node and ask whether to install it now (don't install without a yes). If they agree, install with the OS-appropriate tool (winget/choco on Windows, `brew install node` on macOS, distro package manager or nvm on Linux), then re-check. If they decline, stop — the flow below can't run without Node.
2. **Relay check (cross-CLI handoff).** Run `node .claude/scripts/relay-up.cjs`.
   - `relay.json` missing or `enabled: false` → it prints one line and exits; the flow runs single-agent, as normal. Nothing else to do.
   - `enabled: true` → it starts the relay supervisor (detached) if it isn't already up and prints the rotation. From now on, if you stop mid-feature (see *Stopping mid-feature*) the supervisor launches the next CLI in the rotation to continue from your `handoff.md`.
   - `enabled: true` but the config is unusable → it exits non-zero and lists what's wrong. Fix `relay.json` (or set `enabled: false`) before continuing.
   - The user asked for the relay but `relay.json` is still `enabled: false` → run `node .claude/scripts/relay-detect.cjs`, then the interview in *Agent relay* (cloud/local/hybrid, backends, agents, route, fallback), write the config, then re-run this step.
3. Run `node .claude/scripts/check-remote.cjs`. Fetches remote refs, prints `CHANGED|...` or `UNCHANGED|...`, exits 0 (changed) or 1 (unchanged/error) — the orchestrator must select and build from the latest known state, not a stale local view. On `CHANGED`, tell the user the remote moved (commit count in `behind=`) and ask before pulling — never auto-pull over uncommitted work.
4. Run `node .claude/scripts/get-current.cjs`. Returns the `IN PROCESS` feature (resume) or the next pending one.
   - If it also prints a `HANDOFF|present|...` line: read `.claude/handoff.md` **first**. It's the previous agent's relay note — what it did this leg, the next concrete step, commands already run (don't redo them), landmines, and uncommitted files. It may have been written by a different CLI.
   - Resuming: also check `git status` / `git diff` for half-done work. The prior attempt's session context is gone; `handoff.md` plus half-written code are your only trace.
5. Read that feature file and `notes.md`.
6. Run `node .claude/scripts/start-feature.cjs <id>` before changing code.
7. Check `git status` / `git diff` for any pre-existing work in the tree (not just on resume) and preserve unrelated user changes — never fold them into this feature's commit.
8. **Dev** implements per the feature's `requirements`.
   - Reuse what `notes.md` says (e.g. existing components). Don't reinvent what exists.
   - `[frontend]` Read `endpoints.md` to call the API. Building/changing UI: read `DESIGN.md` and use its tokens + canonical components. Never hardcode colors/spacing or hand-roll a component that already exists.
   - `[backend]` Creating/changing an endpoint = update **route + `endpoints.md` + Bruno request as one unit**. If they drift, the tester validates a contract that no longer exists. For a new or broad API suite, run `/generate-api-test`; it uses `api-spec-reader` → `api-flow-connector` → `bruno-request-builder` → `bruno-test-engineer`.
9. **Dev** writes or updates automated coverage proving the feature's observable behavior before advancing.
   - `[frontend]` Apply *Playwright E2E architecture* above. Use Playwright through the real UI when the change affects a critical journey, navigation, permissions, integration, or cross-component interaction; cover the happy path and introduced failure/edge case. Otherwise use the appropriate unit/component test. Never duplicate component selectors in page objects or specs.
   - `[backend]` The updated/added Bruno request (previous bullet) **is** this feature's test — no separate test file needed.
   - `[testing]` The scenario/suite itself is the feature; this step is redundant with step 8.
10. **Tester** runs `node .claude/scripts/verify.cjs`, reads exit code + log. It runs repository tests and SonarQube analysis concurrently; both must pass. Scanner errors and failed quality gates block completion. Rerun after source changes; never weaken the quality gate. SonarQube Community records analyses on its main branch even for other checkouts: report the checkout branch and commit. Do not run concurrent scans of the same project.
   - `[backend]` Old request fails: check the feature's `requirements`. Did it intentionally touch that endpoint? → contract changed, update the Bruno request (not a regression). Didn't touch it? → regression, fix the code.
   - Test fails → return the log to Dev, iterate. Don't advance. Fix the source code, not the assertion (unless the assertion is genuinely wrong — say so explicitly).
11. Run `node .claude/scripts/mark-ended.cjs <id>`. Re-runs the test, writes `ENDED` **only on exit code 0**. On failure it refuses. On success it also clears `.claude/handoff.md`.
12. Create one Git commit for the completed feature. Stage only the files belonging to it — never bundle in unrelated user changes caught in step 7. Concise message identifying the feature (id/slug).
13. Record that commit: `git rev-parse --short HEAD`, then `node .claude/scripts/set-commit.cjs <id> <hash>`. Writes the hash (and, if `origin` resolves to a known git host, its web URL) into `history.md` so `status.html` can link the feature to it.
14. After every feature or task in the current request is done (whether working a single feature or a whole goal), ask the user whether to push the new commits to the remote. Never push without explicit confirmation; keep commits local until then.

---

## Kanban

Board: Plane workspace `scouttech`, project Scouttech (SCOUT), label `repo:scouttech-ui`. Use the `kanban` skill (config in `.claude/kanban.json`, credentials profile `scouttech`). Move the card at every step; cards are assigned to the board user; never duplicate a card (look it up by `{id} {slug}`).

| Flow moment | Stage |
|---|---|
| Feature requested (`add-feature` discuss) | `idea` |
| Card refined + feature file written | `ready` |
| Step `start-feature.cjs` | `doing` |
| Dev finished, before tests | `testing` |
| Tests fail | `doing` (or `ready` if no agent available) |
| Tests OK + `mark-ended` + commit | `pre` |
| Push + tag pushed (user-confirmed) | `pro` |

`done` only when the user confirms an app consumes the release. A board failure never blocks the flow; report the stale card.

---

## Stopping mid-feature (relay handoff)

The harness is designed so a fresh agent — a new session, or a **different CLI** (Claude Code, Codex, Antigravity) — can pick up an unfinished feature. `history.md` already records which feature is `IN_PROCESS`; `handoff.md` carries the part that isn't in code yet.

If you stop while a feature is `IN_PROCESS` for **any** reason — running low on context/tokens, hitting a per-agent budget, being interrupted, or getting blocked — do this **before** you stop:

1. `node .claude/scripts/write-handoff.cjs <reason>` — `reason` is `near-limit` | `budget` | `manual` | `blocked` | `error`. This stamps the header of `.claude/handoff.md` (timestamp, your agent id from `HARNESS_AGENT`, the in-flight feature).
2. Fill every section in `.claude/handoff.md`: what you did this leg, the next concrete step, commands already run (so the next agent doesn't redo setup), landmines, and which files are touched but uncommitted.
3. Do **not** commit or `mark-ended` a half-done feature. Leave the working tree as-is; the note plus the diff are the handoff.

The next agent's step 4 (`get-current.cjs`) will surface the note and it reads `handoff.md` before touching anything. `mark-ended.cjs` deletes the note once the feature lands.

Keep `handoff.md` under about 5 KB. Replace it, never append; move older history to a dated archive file (`.claude/handoff-archive-YYYY-MM-DD.md`).

**When the relay is enabled** (step 2): the supervisor polls `handoff.md`. A reason of `near-limit`, `blocked`, `budget`, or `error` makes it launch another agent (per `route` / `rotation`) to resume this feature. `manual` does not trigger a relay — use it when you're stopping and a human will resume. So: approaching your own context/token limit → `write-handoff.cjs near-limit`, fill the note, stop. If you stopped because of a **quota / rate-limit / usage cap**, use `write-handoff.cjs blocked` and say so in the note — that is what triggers cloud→local fallback.

---

## Agent relay (cross-CLI + cloud/local)

Optional. Off unless `.claude/relay.json` has `enabled: true`. Read `.claude/relay.md` (mechanics, `relay.json` schema, setup interview, fallback rules) only when enabling or changing the relay.

---

## Context budget (ScoutTech-wide rule: ~200k tokens)

Sessions get much more expensive once the conversation passes ~200k tokens of context. This applies to **every** ScoutTech project (api, frontends, tools). Keep each conversation under that line:

- **Check before starting anything big.** After each feature lands (`ENDED`, committed, commit recorded) check how much context this conversation uses (`/context`, or the status line). Also check before starting a feature and while implementing a long one.
- **Threshold.** If usage is at or above ~150k, or the next feature would plausibly push the conversation past ~200k (large UI + tests + several long file reads), **do not start it here**. Prefer finishing the current feature cleanly over stopping half-way.
- **Hand over to a fresh conversation** instead of continuing:
  1. Get to a clean boundary: current feature `ENDED` + committed (or, if truly mid-feature, leave the tree as is).
  2. `node .claude/scripts/write-handoff.cjs near-limit` and fill `.claude/handoff.md` (what's done, the next concrete step: "run the Flow from step 3; `get-current.cjs` returns the next PENDING feature", landmines). `history.md` + `notes.md` remain the source of truth.
  3. **Do not open other terminals or launch other `claude` processes** (no external terminal windows, no relay auto-launch, no `--dangerously-skip-permissions` sessions). The agent cannot run `/clear` itself — it is a user command.
  4. Tell the user in one short line: "Contexto cerca de 200k: haz `/clear` y escribe 'continúa'." Then stop; the next conversation resumes from `handoff.md` + `history.md`.
- **Never** push through a feature "just because it is almost done" when the next one won't fit; the handover is cheap, a 200k+ conversation is not.
- Prefer cheap context habits: read only the files a feature touches, avoid dumping long logs (pipe test output through `grep`/`tail`), and keep scratch scripts outside the repo.

## Performance and security stage

- `verify.cjs` runs `perf.cjs` and `security.cjs` after `test.cjs` (which builds). Both are part of the gate; a missing script is skipped, a failing one blocks.
- `security.cjs`: secret scan of added lines and new files, and high/critical `npm audit` advisories not listed in `.claude/security-baseline.json`. A check that cannot run reports SKIPPED, never PASS.
- `perf.cjs`: JS+CSS gzip total and images/fonts over 500 KB, against `.claude/perf-budget.json`. Fails if JS+CSS grows more than 10% or a new oversized asset appears.
- Baselines change only with `--update --reason "<why>"`, and the same reason goes in the card. Commit both baseline files.
- A card touching auth, permissions, payments, uploads, personal data or new endpoints also gets a security review of its diff by the mid-tier model before merge.
- A card touching list endpoints or heavy screens states pagination or lazy loading in its requirements.

## Cleanup stage

- After a card's branch is merged into `dev`, remove its worktree and stop the dev servers you started. `cleanup.cjs --worktrees` removes only clean worktrees whose HEAD is already in `origin/dev`, `origin/main` or `origin/master`; never force.
- Gates tear down their own compose stacks with `down -v`. `mark-ended.cjs` runs `cleanup.cjs` itself.
- Run `node .claude/scripts/cleanup.cjs --report` first: it deletes nothing and prints the size of each leftover.
- Docker leftovers go only with `--docker`, and only for project prefixes listed in `.claude/cleanup.json` (`dockerProjectPrefixes`, empty by default). Never `docker system prune` or force flags.
- Anything that deletes data outside the harness's own files (volumes with data, other worktrees, user files) needs the user's OK first.

## Hard rules

- **Never** mark `ENDED` by hand or "because it looks fine." Only via `mark-ended.cjs`, which verifies first — and that verification includes the automated test suite, not just build/lint.
- `[frontend]` A feature isn't done without passing automated coverage proving its observable behavior. Playwright is required for changed critical journeys and UI integrations; unit/component coverage is valid for isolated behavior.
- Ownership: **state** lives in `history.md` (scripts write it). Feature **content** in its file. **Current system state** in the code.
- Feature files are **immutable**; they describe intent at their moment, not the present. To change shipped work (e.g. add OAuth to an existing login), **create a new feature**; don't edit the old one. Leave a breadcrumb in the new feature's `requirements` ("extends/replaces feature N").
- Don't reread the whole project to orient: use the tree, `notes.md`, and open only the files the feature touches.
- One commit per `ENDED` feature, scoped to that feature's files only. Commits stay local until the user explicitly confirms a push.
- Never stop on an `IN_PROCESS` feature without writing `handoff.md` (see *Stopping mid-feature*). A stale or missing note forces the next agent to reverse-engineer your half-done work from the diff alone.

---

## Model routing

When the CLI lets you pick a model or delegate to a sub-agent, split by role, not by CLI:

- **Feature definition and planning** (turning approved requirements into a precise, testable plan): the most capable model available (Claude: Opus; Codex: its top-tier model).
- **Implementation and routine testing** (writing the approved code, E2E coverage, running the normal test loop): the fastest/cheapest capable model (Claude: Haiku; Codex: its lightweight model).
- **Bugs, corrections, refactors** (fixing shipped work, judgment-heavy changes): the balanced mid-tier model (Claude: Sonnet; Codex: its mid-tier model).

Never use routing to skip the feature cycle: requirements still need approval before a `PENDING` feature starts, and `mark-ended.cjs` stays the completion gate regardless of which model did the work. If the CLI exposes no model selection, follow the same role split with whatever single model is available.

**With the relay enabled**, this same split is also expressed *across* agents: `route.<phase>.chain` in `relay.json` orders which agent (hence which CLI + model, cloud or local) takes a feature of that phase, and `fallback` escalates local→cloud on repeated failure or cloud→local on quota exhaustion. In-session model picking (above) and the relay's cross-agent routing are complementary — the relay only acts when a leg stops; within a leg you still pick your own model by role.

---

## Scripts

All under `.claude/scripts/`, run as `node .claude/scripts/<name>.cjs [args]` (Node required — see Flow step 1).

- `check-remote.cjs` — `git fetch --prune`, reports `CHANGED`/`UNCHANGED` vs upstream. Exit 0=changed, 1=unchanged/error.
- `get-current.cjs` — `IN_PROCESS` feature, else next `PENDING`. Prints a second `HANDOFF|present|...` line when `.claude/handoff.md` holds an unconsumed relay note.
- `write-handoff.cjs <reason>` — Stamps `.claude/handoff.md`'s header for a relay handoff (`reason`: `near-limit`|`budget`|`manual`|`blocked`|`error`). You fill the body sections. Run before stopping on an `IN_PROCESS` feature.
- `start-feature.cjs <id>` — Marks a feature `IN_PROCESS`.
- `set-state.cjs <id> <state>` — Engine: rewrites a feature's state (also used for `TESTING`).
- `test.cjs` — Runs the repo test (build+typecheck+lint+E2E for frontend, Bruno for backend). Exit 0 = pass.
- `mark-ended.cjs <id>` — Runs `test.cjs`; marks `ENDED` only on pass. Deletes `.claude/handoff.md` on success (nothing in flight).
- `cleanup.cjs [--all] [--dry] [--quiet] [--tmp-only] [--report] [--worktrees] [--docker]` — Runs by itself (quiet, age-based) from `start-feature`, every `verify`/test run (pass or fail) and `write-handoff`; `mark-ended` also clears repo reports. Deletes only what the harness owns: `.claude/tmp/` (older than 30 min, or all with `--all`), git-ignored `test-results/`, `playwright-report/`, `.ts-node/`, `.scannerwork/`, and prunes stale git worktrees. Never touches tracked files or the shared OS temp (`--system-tmp` = manual one-off sweep of known ts-node/Playwright residue there); always exits 0. `--report` = dry run of everything (sizes of worktrees and docker leftovers too). `--worktrees` removes clean worktrees already merged into `origin/dev|main|master` (never `--force`, never follows links). `--docker` removes idle compose stacks matching `dockerProjectPrefixes` in `.claude/cleanup.json` (no running container, idle 2 h+; containers, named volumes, built images; never prune, never anonymous volumes). Without the flags, worktrees and docker only report.
- `set-commit.cjs <id> <hash>` — Records a feature's commit hash (+ web URL from `origin`, if resolvable) into `history.md`.
- `add-note.cjs "text"` — Appends to `notes.md`.
- `tree.cjs` — Regenerates the project file tree.
- `relay-up.cjs` — Flow step 2. Starts the relay supervisor (detached) if `relay.json` is `enabled` and it isn't already running. No-op when relay is off.
- `relay-supervisor.cjs start|status|stop|tick` — The relay loop (normally started by `relay-up.cjs`, not by hand). `status` / `stop` to inspect or halt it; `tick --dry` shows the next decision without launching.
- `relay-detect.cjs [--json]` — Scan this machine for agent CLIs, local runtimes + models, GPU VRAM, cloud availability. Feeds the relay interview.
- `relay-config.cjs [--validate|--launcher]` — Inspect / validate `relay.json`; `--launcher` prints what `auto` resolves to here.
- `relay-backend.cjs up|swap|down|status <backend> [model]` — Bring a local model backend's server up, load/unload models, keep VRAM under budget (LRU). Called by the supervisor before launching a local agent; also usable by hand.
- `security.cjs [--update --reason "..."]` — Gate stage (run by `verify.cjs`): secret scan of lines added since the base branch + uncommitted/untracked files; `npm audit --omit=dev` when `package-lock.json` exists. Baseline `.claude/security-baseline.json` (commit it).
- `perf.cjs [--update --reason "..."]` — Gate stage (run by `verify.cjs` after the build): gzip size of JS+CSS and oversized images/fonts in `dist/` or `build/`, against `.claude/perf-budget.json` (commit it).
- `_lib.cjs`, `relay-lib.cjs` — Shared helpers (not run directly).
- `status.html` — Not a script; open (via a local http server) to watch `history.md` + feature content live.

## Branches, versions and releases

This repo is a **library**, not a deployed app: no Dokploy, no PRE/PRO environments.

- Work and commit on `main`.
- Distribution is a git dependency pinned to a tag: `"scouttech-ui": "github:hectorrdez/scouttech-ui#vX.Y.Z"`. No npm registry.
- Semver. Every release = bump `package.json` `version` + `CHANGELOG.md` entry + annotated tag `vX.Y.Z`. Push and tag only with explicit user confirmation.
- Consumer apps never patch a local copy: a change an app needs becomes a new feature here and a new `v0.x.y` tag.
- Kanban: `pre` stage = committed on `main` (tests green); `pro` stage = pushed + tag pushed; `done` = user confirms an app consumes the tag.

## UI/E2E tests

UI/E2E scenarios for this product live in **09-scouttech-testing** (`features/scouttech-ui/`, tag `@scouttech-ui`), not in this repo (card SCOUT-518). `test.cjs` keeps typecheck, lint, build, Vitest coverage and the Sonar inputs; the local Playwright demo specs in `e2e/` stay as they are.

- New UI journeys: create a card with label `repo:scouttech-testing-fw` and add the scenario in 09. Do not add UI scenarios to this repo.
- Run against this branch's local demo server (use the session's `E2E_PORT`, e.g. 5183):
  `E2E_PORT=5183 node .claude/scripts/ui-gate.cjs`
  It runs 09 with `PRODUCT=scouttech-ui ENV=local BASE_URL=http://127.0.0.1:5183 HEADLESS=true`, starts the demo server only if none answers on that port, and returns 09's exit code. 09 is found through `SCOUTTECH_TESTING_DIR`, else the sibling folder `09-scouttech-testing` of the main clone.
- Run against PRE after a dev deploy: in 09, `PRODUCT=scouttech-ui ENV=pre npm run test:product` (needs 09's PRE credentials in its `.env`). The Jenkins PRE pipeline runs the same suite on schedule.

## Library rules

- Every new or changed exported component must be added to `demo/App.tsx` with all its variants, sizes and states (disabled, loading, hint/error, focus). Run it locally with `npm run demo` (no deploy).
