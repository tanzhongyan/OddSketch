/**
 * Starts the full local OddSketch stack: local Supabase, Drizzle migrations against it,
 * the Cloudflare Worker (`make workers-dev`), and the Next.js app (`make dev`).
 * One Ctrl-C stops every process. Run with `make dev-all`.
 */
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

export const LOCAL_SUPABASE_DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
export const LOCAL_SUPABASE_HEALTH_URL = "http://127.0.0.1:54321/auth/v1/health";

const DEV_VARS_RELATIVE_PATH = path.join("workers", ".dev.vars");
const HEALTH_POLL_INTERVAL_MS = 500;
const HEALTH_POLL_MAX_ATTEMPTS = 120;

export interface CommandSpec {
  command: string;
  args: string[];
  env?: Record<string, string>;
}

export interface ServiceSpec extends CommandSpec {
  name: string;
}

export interface DevAllPlan {
  devVarsPath: string;
  healthUrl: string;
  supabaseStart: CommandSpec;
  supabaseStop: CommandSpec;
  migrate: CommandSpec;
  services: ServiceSpec[];
}

export interface SpawnedService {
  exited: Promise<number>;
  kill(): void;
}

export interface ServiceOutputCallbacks {
  onStdout(chunk: string): void;
  onStderr(chunk: string): void;
}

export interface DevAllDeps {
  cwd: string;
  exists(filePath: string): boolean;
  runOnce(spec: CommandSpec): Promise<number>;
  spawnService(spec: ServiceSpec, callbacks: ServiceOutputCallbacks): SpawnedService;
  checkHealth(url: string): Promise<boolean>;
  sleep(ms: number): Promise<void>;
  stdout(text: string): void;
  stderr(text: string): void;
  onSignal(signals: readonly NodeJS.Signals[], handler: () => void): () => void;
}

export function buildDevAllPlan(cwd: string): DevAllPlan {
  return {
    devVarsPath: path.join(cwd, DEV_VARS_RELATIVE_PATH),
    healthUrl: LOCAL_SUPABASE_HEALTH_URL,
    supabaseStart: { command: "supabase", args: ["start"] },
    supabaseStop: { command: "supabase", args: ["stop"] },
    migrate: {
      command: "make",
      args: ["db-migrate"],
      env: {
        DATABASE_URL: LOCAL_SUPABASE_DB_URL,
        DATABASE_DIRECT_URL: LOCAL_SUPABASE_DB_URL,
      },
    },
    services: [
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
    ],
  };
}

/** Prefixes every non-empty line in `chunk` with `[<prefix>] `. */
export function prefixLines(prefix: string, chunk: string, write: (line: string) => void): void {
  const tag = `[${prefix}] `;
  for (const line of chunk.split(/\r?\n/)) {
    if (line.length > 0) write(`${tag}${line}\n`);
  }
}

export async function runDevAll(deps: DevAllDeps): Promise<number> {
  const plan = buildDevAllPlan(deps.cwd);

  if (!deps.exists(plan.devVarsPath)) {
    deps.stderr(
      "Missing workers/.dev.vars — copy workers/.dev.vars.example to workers/.dev.vars and fill in the secrets.\n",
    );
    return 1;
  }

  const startCode = await deps.runOnce(plan.supabaseStart);
  if (startCode !== 0) {
    deps.stderr(`supabase start failed with exit code ${startCode}.\n`);
    return startCode;
  }

  let healthy = false;
  for (let attempt = 0; attempt < HEALTH_POLL_MAX_ATTEMPTS; attempt++) {
    if (await deps.checkHealth(plan.healthUrl)) {
      healthy = true;
      break;
    }
    await deps.sleep(HEALTH_POLL_INTERVAL_MS);
  }
  if (!healthy) {
    deps.stderr(`Timed out waiting for local Supabase health at ${plan.healthUrl}.\n`);
    return 1;
  }

  const migrateCode = await deps.runOnce(plan.migrate);
  if (migrateCode !== 0) {
    deps.stderr(`Migrations failed with exit code ${migrateCode}.\n`);
    return migrateCode;
  }

  const running: SpawnedService[] = [];
  for (const spec of plan.services) {
    const proc = deps.spawnService(spec, {
      onStdout: (chunk) => prefixLines(spec.name, chunk, deps.stdout),
      onStderr: (chunk) => prefixLines(spec.name, chunk, deps.stderr),
    });
    running.push(proc);
  }

  let stopping = false;
  const stopAll = () => {
    if (stopping) return;
    stopping = true;
    for (const proc of running) {
      proc.kill();
    }
  };

  let resolveSignal!: () => void;
  const signalled = new Promise<void>((resolve) => {
    resolveSignal = resolve;
  });

  const unregister = deps.onSignal(["SIGINT", "SIGTERM"], () => {
    stopAll();
    resolveSignal();
  });

  try {
    const exitCode = await Promise.race([
      signalled.then(() => 0),
      ...running.map((proc) => proc.exited),
    ]);
    stopAll();
    await Promise.allSettled(running.map((proc) => proc.exited));
    await deps.runOnce(plan.supabaseStop);
    return exitCode;
  } finally {
    unregister();
  }
}

function killChildTree(child: ChildProcess): void {
  if (child.killed || child.exitCode !== null) return;
  if (process.platform === "win32" && child.pid) {
    const killer = spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
      stdio: "ignore",
      windowsHide: true,
    });
    killer.on("error", () => {
      child.kill();
    });
    return;
  }
  if (process.platform !== "win32" && child.pid) {
    try {
      process.kill(-child.pid, "SIGTERM");
      return;
    } catch {
      // Process group may already have exited; fall back to direct signal.
    }
  }
  child.kill("SIGTERM");
}

function defaultDeps(): DevAllDeps {
  const cwd = process.cwd();
  const useShell = process.platform === "win32";

  return {
    cwd,
    exists: existsSync,
    runOnce: (spec) =>
      new Promise<number>((resolve) => {
        const child = spawn(spec.command, spec.args, {
          cwd,
          env: spec.env ? { ...process.env, ...spec.env } : process.env,
          stdio: "inherit",
          shell: useShell,
        });
        child.on("error", () => resolve(1));
        child.on("close", (code) => resolve(code ?? 1));
      }),
    spawnService: (spec, callbacks) => {
      const child = spawn(spec.command, spec.args, {
        cwd,
        env: spec.env ? { ...process.env, ...spec.env } : process.env,
        stdio: ["ignore", "pipe", "pipe"],
        shell: useShell,
        detached: process.platform !== "win32",
      });
      child.stdout?.on("data", (buf: Buffer) => callbacks.onStdout(buf.toString("utf8")));
      child.stderr?.on("data", (buf: Buffer) => callbacks.onStderr(buf.toString("utf8")));
      const exited = new Promise<number>((resolve) => {
        child.on("error", () => resolve(1));
        child.on("close", (code) => resolve(code ?? 0));
      });
      return {
        exited,
        kill: () => killChildTree(child),
      };
    },
    checkHealth: async (url) => {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
        return res.ok;
      } catch {
        return false;
      }
    },
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
    onSignal: (signals, handler) => {
      for (const sig of signals) process.on(sig, handler);
      return () => {
        for (const sig of signals) process.off(sig, handler);
      };
    },
  };
}

if (import.meta.main) {
  const exitCode = await runDevAll(defaultDeps());
  process.exit(exitCode);
}
