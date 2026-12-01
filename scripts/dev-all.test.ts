import { describe, expect, it, vi } from "vitest";
import {
  buildDevAllPlan,
  type DevAllDeps,
  LOCAL_SUPABASE_DB_URL,
  LOCAL_SUPABASE_HEALTH_URL,
  prefixLines,
  runDevAll,
  type SpawnedService,
} from "./dev-all";

function makeFakeService(onKill?: () => void) {
  let resolveExit!: (code: number) => void;
  const exited = new Promise<number>((resolve) => {
    resolveExit = resolve;
  });
  const kill = vi.fn(() => {
    onKill?.();
    resolveExit(0);
  });
  const service: SpawnedService = {
    exited,
    kill,
  };
  return { service, kill, resolveExit };
}

describe("buildDevAllPlan", () => {
  it("targets local Supabase Postgres for migrations and starts worker and app", () => {
    const plan = buildDevAllPlan("/repo");
    expect(plan.devVarsPath).toMatch(/workers[\\/]\.dev\.vars$/);
    expect(plan.healthUrl).toBe(LOCAL_SUPABASE_HEALTH_URL);
    expect(plan.supabaseStart).toEqual({ command: "supabase", args: ["start"] });
    expect(plan.migrate).toEqual({
      command: "make",
      args: ["db-migrate"],
      env: {
        DATABASE_URL: LOCAL_SUPABASE_DB_URL,
        DATABASE_DIRECT_URL: LOCAL_SUPABASE_DB_URL,
      },
    });
    expect(plan.services).toEqual([
      { name: "worker", command: "make", args: ["workers-dev"] },
      {
        name: "app",
        command: "make",
        args: ["dev"],
        env: {
          DATABASE_URL: LOCAL_SUPABASE_DB_URL,
          DATABASE_DIRECT_URL: LOCAL_SUPABASE_DB_URL,
        },
      },
    ]);
  });
});

describe("prefixLines", () => {
  it("prefixes each non-empty line with the service tag", () => {
    const out: string[] = [];
    prefixLines("worker", "ready on 8787\nlistening\n", (line) => out.push(line));
    expect(out).toEqual(["[worker] ready on 8787\n", "[worker] listening\n"]);
  });
});

describe("runDevAll", () => {
  it("prints a one-line fix and exits 1 when workers/.dev.vars is missing", async () => {
    const errLines: string[] = [];
    const runOnce = vi.fn();
    const spawnService = vi.fn();

    const code = await runDevAll({
      cwd: "/repo",
      exists: () => false,
      runOnce,
      spawnService,
      checkHealth: vi.fn(),
      sleep: vi.fn(),
      stdout: vi.fn(),
      stderr: (line) => errLines.push(line),
      onSignal: vi.fn(() => () => {}),
    });

    expect(code).toBe(1);
    expect(errLines.join("")).toContain("workers/.dev.vars");
    expect(errLines.join("")).toContain("workers/.dev.vars.example");
    expect(runOnce).not.toHaveBeenCalled();
    expect(spawnService).not.toHaveBeenCalled();
  });

  it("starts Supabase, waits for health, migrates, runs worker and app, and stops all on SIGINT", async () => {
    const steps: string[] = [];
    const handlers: Array<() => void> = [];
    const workerProc = makeFakeService(() => steps.push("kill:worker"));
    const appProc = makeFakeService(() => steps.push("kill:app"));
    let healthChecks = 0;

    const deps: DevAllDeps = {
      cwd: "/repo",
      exists: () => true,
      runOnce: vi.fn(async (spec) => {
        steps.push(`run:${spec.command} ${spec.args.join(" ")}`);
        return 0;
      }),
      checkHealth: vi.fn(async () => {
        healthChecks += 1;
        steps.push(`health:${healthChecks}`);
        return healthChecks >= 2;
      }),
      sleep: vi.fn(async () => {}),
      spawnService: vi.fn((spec, callbacks) => {
        steps.push(`spawn:${spec.name}:${spec.command} ${spec.args.join(" ")}`);
        callbacks.onStdout(`${spec.name} ready\n`);
        return spec.name === "worker" ? workerProc.service : appProc.service;
      }),
      stdout: (line) => steps.push(`out:${line.trim()}`),
      stderr: vi.fn(),
      onSignal: (_signals, handler) => {
        handlers.push(handler);
        return () => {
          handlers.length = 0;
        };
      },
    };

    const running = runDevAll(deps);

    // Wait a tick for async startup steps to reach signal wait
    await vi.waitFor(() => {
      expect(handlers.length).toBeGreaterThan(0);
    });

    // Simulate Ctrl-C
    handlers[0]?.();

    const code = await running;
    expect(code).toBe(0);
    expect(workerProc.kill).toHaveBeenCalledTimes(1);
    expect(appProc.kill).toHaveBeenCalledTimes(1);
    expect(steps).toEqual([
      "run:supabase start",
      "health:1",
      "health:2",
      "run:make db-migrate",
      "spawn:worker:make workers-dev",
      "out:[worker] worker ready",
      "spawn:app:make dev",
      "out:[app] app ready",
      "kill:worker",
      "kill:app",
      "run:supabase stop",
    ]);
  });

  it("exits 1 if migrations fail and does not start worker or app", async () => {
    const spawnService = vi.fn();
    const code = await runDevAll({
      cwd: "/repo",
      exists: () => true,
      runOnce: vi.fn(async (spec) => (spec.args[0] === "db-migrate" ? 2 : 0)),
      checkHealth: vi.fn(async () => true),
      sleep: vi.fn(async () => {}),
      spawnService,
      stdout: vi.fn(),
      stderr: vi.fn(),
      onSignal: vi.fn(() => () => {}),
    });

    expect(code).toBe(2);
    expect(spawnService).not.toHaveBeenCalled();
  });
});
