---
id: "025"
slug: ui-gate-delegation
title: UI/E2E scenarios delegated to scouttech-testing (09) via ui-gate
role: frontend
type: feature
extends: null
---

# UI/E2E scenarios delegated to scouttech-testing (09) via ui-gate

## Description
UI/E2E scenarios for the scouttech-ui product live and run only in 09-scouttech-testing (SCOUT-518, parent SCOUT-500). This repo keeps unit tests, lint, build and Sonar in `test.cjs`, and gets a separate UI gate, `ui-gate.cjs`, that runs the 09 `@scouttech-ui` scenarios against this branch's own demo server.

## Requirements
- Add a "UI/E2E tests" section to `CLAUDE.md` and `AGENTS.md`, identical in both files. It states: scenarios live in 09 (`features/scouttech-ui/`); new UI journeys get a card for `repo:scouttech-testing-fw`; how to run against the branch's local server (`node .claude/scripts/ui-gate.cjs`, served on `E2E_PORT`, `ENV=local BASE_URL=http://127.0.0.1:{E2E_PORT}`); and how to run against PRE after a dev deploy (`ENV=pre`, Jenkins PRE pipeline runs them on schedule).
- New `.claude/scripts/ui-gate.cjs`, Node CommonJS, no external deps:
  - Locates 09. Env `SCOUTTECH_TESTING_DIR` wins; default is the sibling folder `09-scouttech-testing` next to the MAIN clone. From a git worktree the main clone is resolved via `git rev-parse --git-common-dir`, not via the worktree location. A missing 09 prints a clear message and exits non-zero.
  - Requires `E2E_PORT`. Reuses a demo server already answering on that port; otherwise starts `npm run demo -- --port <E2E_PORT> --strictPort` and waits for it. Stops only the server process it started (process tree), never other node processes.
  - Runs 09 `PRODUCT=scouttech-ui ENV=local BASE_URL=http://127.0.0.1:<E2E_PORT> HEADLESS=true PARALLEL=1 node src/main/utils/cli/run-product.cjs` with 09 as cwd, and returns 09's exit code.
  - Product name and dev-server command live in constants at the top of the script, so other frontends can reuse it changing only those.
- `test.cjs`, `verify.cjs`, `sonar.cjs`, `sonar.json` and the existing e2e specs are not changed. `ui-gate.cjs` is not called from `test.cjs`.
- Unit tests for the script's pure logic and orchestration (injected dependencies) live under `src/test/` so Vitest runs them; `src/test/**` is excluded from coverage and Sonar tests.
- No library version bump: docs and scripts only.

## Touches existing endpoints
no

## Done when
- `node .claude/scripts/test.cjs` is green (exit 0) with unchanged behaviour.
- A green real run of `ui-gate.cjs` against this branch's demo server exits 0.
- A run with a deliberately failing scratch scenario exits non-zero (scenario never committed).
- Sonar gate `ScoutTech New Code` passes with 0 new issues.
