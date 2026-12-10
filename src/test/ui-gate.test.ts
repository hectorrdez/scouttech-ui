import path from "node:path";
import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";

// The harness script is CommonJS under .claude/scripts (outside src/, so not in coverage or Sonar inputs).
const requireCjs = createRequire(import.meta.url);
const gate = requireCjs("../../.claude/scripts/ui-gate.cjs") as {
  parsePort: (value: string) => number | null;
  mainRepoRoot: (repoRoot: string, gitCommonDir: string) => string;
  resolveTestingDir: (input: { env: Record<string, string>; mainRoot: string; exists: (file: string) => boolean }) => { dir: string; found: boolean };
  buildGateEnv: (input: { env: Record<string, string>; baseUrl: string }) => Record<string, string>;
  devCommandArgs: (port: number) => string[];
  runGate: (deps: Record<string, unknown>) => Promise<number>;
  PRODUCT: string;
};

type FakeServer = { pid: number; exitCode: number | null };

function fakeDeps(overrides: Record<string, unknown> = {}) {
  const log = vi.fn();
  const server: FakeServer = { pid: 4242, exitCode: null };
  const deps = {
    env: { E2E_PORT: "5183" } as Record<string, string>,
    repoRoot: path.resolve("/work/05-518"),
    gitCommonDir: () => path.resolve("/main/05-scouttech-ui/.git"),
    exists: () => true,
    log,
    checkUrl: vi.fn(async () => true),
    sleep: vi.fn(async () => {}),
    startServer: vi.fn(() => server),
    stopServer: vi.fn(),
    runScenarios: vi.fn(async () => 0),
    serverPolls: 3,
    serverLog: "/tmp/ui-gate-server.log",
    ...overrides,
  };
  return { deps, log, server };
}

describe("ui-gate parsePort", () => {
  it("accepts a plain port number", () => {
    expect(gate.parsePort("5183")).toBe(5183);
    expect(gate.parsePort(" 5181 ")).toBe(5181);
  });

  it("rejects missing, non-numeric and out-of-range values", () => {
    expect(gate.parsePort(undefined as unknown as string)).toBeNull();
    expect(gate.parsePort("")).toBeNull();
    expect(gate.parsePort("abc")).toBeNull();
    expect(gate.parsePort("5x")).toBeNull();
    expect(gate.parsePort("1")).toBeNull();
    expect(gate.parsePort("123456")).toBeNull();
  });
});

describe("ui-gate mainRepoRoot", () => {
  it("resolves the main clone from a relative .git (main clone) and from an absolute .git (worktree)", () => {
    expect(gate.mainRepoRoot("/main/05-scouttech-ui", ".git")).toBe(path.resolve("/main/05-scouttech-ui"));
    expect(gate.mainRepoRoot("/work/05-518", "/main/05-scouttech-ui/.git")).toBe(path.resolve("/main/05-scouttech-ui"));
  });
});

describe("ui-gate resolveTestingDir", () => {
  it("defaults to the sibling 09 folder of the main clone", () => {
    const mainRoot = path.resolve("/proyectos/eco/05-scouttech-ui");
    const result = gate.resolveTestingDir({ env: {}, mainRoot, exists: () => true });
    expect(result).toEqual({ dir: path.resolve("/proyectos/eco/09-scouttech-testing"), found: true });
  });

  it("uses SCOUTTECH_TESTING_DIR when set", () => {
    const result = gate.resolveTestingDir({ env: { SCOUTTECH_TESTING_DIR: "/elsewhere/09" }, mainRoot: "/x", exists: () => true });
    expect(result.dir).toBe(path.resolve("/elsewhere/09"));
    expect(result.found).toBe(true);
  });

  it("reports not found when the runner is missing", () => {
    const result = gate.resolveTestingDir({ env: {}, mainRoot: "/x/05", exists: () => false });
    expect(result.found).toBe(false);
  });
});

describe("ui-gate buildGateEnv", () => {
  it("targets the local dev server headless with one worker and drops any card filter", () => {
    const env = gate.buildGateEnv({ env: { CARD: "scout-1", PATH: "p" }, baseUrl: "http://127.0.0.1:5183" });
    expect(env).toMatchObject({
      PRODUCT: "scouttech-ui",
      ENV: "local",
      BASE_URL: "http://127.0.0.1:5183",
      HEADLESS: "true",
      PARALLEL: "1",
      PATH: "p",
    });
    expect(env).not.toHaveProperty("CARD");
  });

  it("keeps an explicit PARALLEL", () => {
    const env = gate.buildGateEnv({ env: { PARALLEL: "2" }, baseUrl: "http://127.0.0.1:5181" });
    expect(env.PARALLEL).toBe("2");
  });
});

describe("ui-gate devCommandArgs", () => {
  it("puts the port into the demo dev-server command", () => {
    expect(gate.devCommandArgs(5183)).toEqual(["run", "demo", "--", "--port", "5183", "--strictPort"]);
  });
});

describe("ui-gate runGate", () => {
  it("returns 2 without E2E_PORT and runs nothing", async () => {
    const { deps, log } = fakeDeps({ env: {} });
    expect(await gate.runGate(deps)).toBe(2);
    expect(deps.runScenarios).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(expect.stringContaining("E2E_PORT"));
  });

  it("returns 2 with a clear message when 09 is missing", async () => {
    const { deps, log } = fakeDeps({ exists: () => false });
    expect(await gate.runGate(deps)).toBe(2);
    expect(deps.runScenarios).not.toHaveBeenCalled();
    expect(deps.startServer).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(expect.stringContaining("09-scouttech-testing"));
  });

  it("reuses a server already answering on the port and does not stop it", async () => {
    const { deps, log } = fakeDeps();
    expect(await gate.runGate(deps)).toBe(0);
    expect(deps.startServer).not.toHaveBeenCalled();
    expect(deps.stopServer).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(expect.stringContaining("reusing"));
  });

  it("starts its own server, waits for it, runs and stops it, returning 09's exit code", async () => {
    let answers = 0;
    const { deps, server } = fakeDeps({
      checkUrl: vi.fn(async () => {
        answers += 1;
        return answers > 2; // first probe false, then the server answers
      }),
      runScenarios: vi.fn(async () => 1),
    });
    expect(await gate.runGate(deps)).toBe(1);
    expect(deps.startServer).toHaveBeenCalledWith(5183);
    expect(deps.sleep).toHaveBeenCalled();
    expect(deps.runScenarios).toHaveBeenCalledWith(
      path.resolve("/main/09-scouttech-testing"),
      expect.objectContaining({ BASE_URL: "http://127.0.0.1:5183", PRODUCT: gate.PRODUCT, ENV: "local" }),
    );
    expect(deps.stopServer).toHaveBeenCalledWith(server);
  });

  it("stops the server it started even when the scenarios throw", async () => {
    const { deps, server } = fakeDeps({
      checkUrl: vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true),
      runScenarios: vi.fn(async () => {
        throw new Error("boom");
      }),
    });
    await expect(gate.runGate(deps)).rejects.toThrow("boom");
    expect(deps.stopServer).toHaveBeenCalledWith(server);
  });

  it("returns 2 and stops the server when it never answers", async () => {
    const { deps, log, server } = fakeDeps({ checkUrl: vi.fn(async () => false), serverPolls: 3 });
    expect(await gate.runGate(deps)).toBe(2);
    expect(deps.sleep).toHaveBeenCalledTimes(3);
    expect(deps.runScenarios).not.toHaveBeenCalled();
    expect(deps.stopServer).toHaveBeenCalledWith(server);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("did not answer"));
  });

  it("gives up early when the started server exits", async () => {
    const { deps, server } = fakeDeps({ checkUrl: vi.fn(async () => false), serverPolls: 10 });
    server.exitCode = 1;
    expect(await gate.runGate(deps)).toBe(2);
    expect(deps.sleep).not.toHaveBeenCalled();
    expect(deps.stopServer).toHaveBeenCalledWith(server);
  });
});
