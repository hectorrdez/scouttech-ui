## Agent relay (cross-CLI + cloud/local, config)

Optional. Lets a stalled feature continue under another agent — a different CLI (Claude Code ↔ Codex ↔ Antigravity ↔ opencode) and/or a different **model backend** (cloud API ↔ local model via LM Studio / Ollama / any OpenAI-compatible endpoint) — with no human in the loop. Off unless `.claude/relay.json` has `enabled: true`.

Two independent axes:
- **Agent** = the CLI that drives the harness (runs the `.cjs` scripts, follows this file). Listed in `agents`.
- **Backend** = what that CLI talks to. `"cloud"` = the CLI's own login (claude, codex). A named entry in `backends` = a local runtime the supervisor can start and load models into.

`opencode` is the usual local driver: point it at a local endpoint via `agents.<name>.env`.

**How it runs:** step 2 (`relay-up.cjs`) starts `relay-supervisor.cjs` detached. Each poll (`poll_seconds`):
- `get-current` → `NONE` (backlog done) → supervisor stops.
- `handoff.md` shows a relay-triggering reason not yet serviced → pick the next agent (below), if its backend is local run `relay-backend.cjs up <backend> <model>` first (start server, load model, evict LRU models to stay under `vram_total_gb − vram_headroom_gb`), then launch it in a fresh terminal (launcher table) with a bootstrap prompt (`relay.prompt.txt`) to resume from `handoff.md`.
- Launched agent makes no commit and doesn't touch `handoff.md` for `budget_minutes` → assumed dead; supervisor stamps an `error` handoff and advances.
- No commit across a full rotation/chain lap → `on_all_exhausted`: `wait` sleeps `reset_wait_minutes` then retries; `stop` halts for a human.

**Which agent next** — per-feature *phase* decides the chain:
- phase = `bugfix` if the feature file's `type: change`, else `implementation` (`planning` isn't auto-detected in the build loop).
- `route.<phase>.chain` is the ordered agent list to try for that feature; the supervisor walks it as legs relay. No `route` entry → falls back to `rotation`.
- **Fallback filters** applied while walking the chain:
  - `fallback.cloud_exhausted: "advance-to-local"` + a `blocked` handoff whose note mentions quota/rate-limit (or the same in `relay.log`) → skip cloud agents for the rest of the session.
  - `fallback.local_unstable: { after_failures: N, action }` → after N capability failures (`blocked`/`error`/budget-timeout) by local agents on this feature, skip local agents (`advance-to-cloud`) or `stop`.
  - `route.<phase>.fallback_on: "test-fail"` — documents that this chain's ordering exists to escalate on capability failure; the walk already advances on every trigger.
- Leaving a local agent for a cloud one with `fallback.free_vram_on_leave_local: true` → `relay-backend.cjs down <backend>` unloads its models.

Control manually: `relay-supervisor.cjs status | stop`, `relay-backend.cjs status|up|swap|down <backend> [model]`, `relay-config.cjs [--validate|--launcher]`, `relay-detect.cjs`. Runtime files: `relay.state`, `relay.log`, `relay.prompt.txt`, `relay.launch.*`.

**Launcher resolution** (`launcher: "auto"`, or force one): `$TMUX` set → tmux new-window; Windows + `wt` → Windows Terminal tab; Windows without `wt` → new `cmd` console; macOS + iTerm → iTerm; macOS → Terminal.app; Linux → `gnome-terminal`/`konsole`/`xfce4-terminal`/`xterm` (first found); otherwise → `headless` (output to `relay.log`).

**`relay.json` schema:**

```jsonc
{
  "enabled": true,
  "launcher": "auto",           // auto | wt | tmux | headless | iterm | apple-terminal | gnome-terminal | konsole | xfce4-terminal | xterm | win-console
  "poll_seconds": 30,
  "budget_minutes": 40,         // per-leg no-progress timeout
  "on_all_exhausted": "wait",   // wait (sleep reset_wait_minutes) | stop
  "reset_wait_minutes": 60,
  "mode": "hybrid",             // cloud | local | hybrid  (interview hint; behaviour follows per-agent `backend`)

  "backends": {
    "lmstudio": { "kind": "lmstudio", "url": "http://127.0.0.1:1234/v1",
                  "server_start": ["lms","server","start"], "gpu": "max",
                  "vram_total_gb": 16, "vram_headroom_gb": 1.5, "context_length": 16384 },
    "ollama":   { "kind": "ollama", "url": "http://127.0.0.1:11434",
                  "server_start": ["ollama","serve"], "vram_total_gb": 16 },
    "remote":   { "kind": "openai-endpoint", "url": "http://gpu-box.lan:8000/v1" }  // externally managed: health-check only
  },

  "agents": {
    "claude-code":    { "cmd": "claude",   "fresh": ["{prompt}"],          "backend": "cloud" },
    "codex":          { "cmd": "codex",    "fresh": ["exec","{prompt}"],   "backend": "cloud" },
    "opencode-local": { "cmd": "opencode", "fresh": ["run","{prompt}"],
                        "backend": "lmstudio", "model": "lmstudio-community/qwen3-coder-30b-a3b-instruct",
                        "env": { "OPENAI_BASE_URL": "http://127.0.0.1:1234/v1", "OPENAI_API_KEY": "lm-studio" } }
  },

  "rotation": ["claude-code", "codex"],          // fallback when no route matches

  "route": {
    "implementation": { "chain": ["opencode-local", "claude-code"], "fallback_on": "test-fail" },
    "bugfix":         { "chain": ["claude-code", "codex"] }
  },

  "fallback": {
    "cloud_exhausted": "advance-to-local",        // advance-to-local | wait | stop
    "local_unstable": { "after_failures": 3, "action": "advance-to-cloud" },  // action: advance-to-cloud | stop
    "free_vram_on_leave_local": true
  }
}
```

Rules: `agents.<name>.cmd` on PATH; `fresh` argv contains `{prompt}` (replaced with a one-line "read relay.prompt.txt"); `agents.<name>.env` is extra environment for that launch (base URL + key for a local endpoint); an agent on a `lmstudio`/`ollama` backend needs a `model`; `backends.<name>` of those kinds need the CLI (`lms` / `ollama`) on PATH. `relay-config.cjs --validate` checks all of it.

**Interview (run once — when the user wants the relay and `relay.json` is still `enabled: false`):**
1. Run `node .claude/scripts/relay-detect.cjs` — reports installed agent CLIs, local runtimes + their models, GPU VRAM, cloud availability.
2. **Cloud, local, or hybrid?** (`mode`)
3. **Backends** — for each local runtime to use: kind (`lmstudio`/`ollama`/`openai-endpoint`), URL, `server_start`, and for a GPU runtime `vram_total_gb` + `vram_headroom_gb` (from the detect report).
4. **Agents** — which CLIs; exact non-interactive launch argv for each (`claude "<prompt>"`, `codex exec "<prompt>"`, `opencode run "<prompt>"` — confirm); for each local agent its `backend`, `model` (an exact key from the detect report), and `env` (base URL + key).
5. **Route** — for `implementation` and `bugfix`, the ordered `chain` of agents to try. (e.g. local model first, cloud as the escalation.)
6. **Fallback** — `cloud_exhausted` action; `local_unstable.after_failures` + action; `free_vram_on_leave_local`.
7. `budget_minutes`, `poll_seconds`, `on_all_exhausted`, `launcher` (`auto` recommended).

Write the answers into `.claude/relay.json`, set `enabled: true`, run `relay-config.cjs --validate`, then re-run step 2. Each CLI still exports `HARNESS_AGENT=<its agent name>` (the launch wrapper does this) so `handoff.md` records who wrote each leg.

---
