/**
 * Spike S2 load run: 8 clients in one room for N minutes. Whoever holds the turn draws one stroke
 * batch every STROKE_BATCH_MS and a guess every GUESS_BROADCAST_MS; every other client times the
 * relay. All clients share this process's clock, so latency is a local subtraction.
 *
 *   bun workers/scripts/load.ts --url ws://127.0.0.1:8787 --minutes 5
 *
 * Tokens are HS256 tokens minted with SUPABASE_JWT_SECRET (local Supabase); WORKER_SECRET
 * initialises the room. Both are read from the environment or workers/.dev.vars.
 * Exits 0 only when the median relay latency is under 150 ms.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  defaultSettings,
  GUESS_BROADCAST_MS,
  type ServerMessage,
  STROKE_BATCH_MS,
  WORKER_SECRET_HEADER,
} from "@repo/shared/contract";
import { SignJWT } from "jose";

const CLIENTS = 8;
const MEDIAN_MAX_MS = 150;

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? (process.argv[i + 1] ?? fallback) : fallback;
}

function devVars(): Record<string, string> {
  try {
    const text = readFileSync(path.resolve(import.meta.dirname, "../.dev.vars"), "utf8");
    return Object.fromEntries(
      text
        .split("\n")
        .filter((line) => /^[A-Z_]+=/.test(line))
        .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]),
    );
  } catch {
    return {};
  }
}

const vars = { ...devVars(), ...process.env };
const wsBase = arg("url", "ws://127.0.0.1:8787").replace(/\/$/, "");
const httpBase = wsBase.replace(/^ws/, "http");
const minutes = Number(arg("minutes", "5"));
const supabaseUrl = arg("supabase", vars.SUPABASE_URL ?? "http://127.0.0.1:54321");
const jwtSecret = vars.SUPABASE_JWT_SECRET ?? "";
const workerSecret = vars.WORKER_SECRET ?? "";

const ids = Array.from(
  { length: CLIENTS },
  (_, i) =>
    `${String(i + 1).padStart(8, "0")}-0000-4000-8000-${String(Date.now()).slice(-12).padStart(12, "0")}`,
);
const code = Array.from({ length: 4 }, () =>
  String.fromCharCode(65 + Math.floor(Math.random() * 26)),
).join("");

const token = (sub: string) =>
  new SignJWT({ is_anonymous: true })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setIssuer(`${supabaseUrl}/auth/v1`)
    .setAudience("authenticated")
    .setIssuedAt()
    .setExpirationTime("2h")
    .sign(new TextEncoder().encode(jwtSecret));

const sentAt = new Map<string, number>();
const latencies: number[] = [];
let incoming = 0;
let holder: string | null = null;
let turnId: string | null = null;
let seq = 0;

interface Client {
  id: string;
  ws: WebSocket;
}

function send(client: Client, message: unknown) {
  if (client.ws.readyState !== WebSocket.OPEN) return;
  client.ws.send(JSON.stringify(message));
  incoming += 1;
}

async function open(id: string): Promise<Client> {
  const ws = new WebSocket(
    `${wsBase}/rooms/${code}?token=${await token(id)}&handle=Load%20${id.slice(7, 8)}`,
  );
  const client = { id, ws };
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data)) as ServerMessage;
    if (message.type === "turn_start") {
      holder = message.holderId;
      turnId = message.turnId;
      seq = 0;
    }
    if (message.type === "stroke") {
      const at = sentAt.get(`${message.turnId}:${message.seq}`);
      if (at !== undefined) latencies.push(performance.now() - at);
    }
  });
  await new Promise<void>((resolve, reject) => {
    ws.addEventListener("open", () => resolve());
    ws.addEventListener("error", () => reject(new Error(`socket ${id} failed`)));
  });
  return client;
}

const percentile = (sorted: number[], p: number) =>
  sorted.length === 0
    ? Number.NaN
    : (sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? Number.NaN);

async function main() {
  const settings = {
    ...defaultSettings(["spk-witch", "spk-storm", "spk-trick", "ani-barn", "ani-pets"]),
    visibility: "private" as const,
    startingLives: 5,
    maxLives: 5,
    fuseSeconds: 30,
    fuseShrinkSeconds: 0,
  };
  const init = await fetch(`${httpBase}/rooms/${code}/init`, {
    method: "POST",
    headers: { "content-type": "application/json", [WORKER_SECRET_HEADER]: workerSecret },
    body: JSON.stringify({ hostId: ids[0], settings }),
  });
  if (init.status !== 201) throw new Error(`init answered ${init.status}`);

  const clients: Client[] = [];
  for (const id of ids) clients.push(await open(id));
  for (const client of clients.slice(1)) send(client, { type: "ready", ready: true });
  await new Promise((resolve) => setTimeout(resolve, 500));
  const host = clients[0] as Client;
  send(host, { type: "start" });

  const started = performance.now();
  const end = started + minutes * 60_000;
  const strokes = setInterval(() => {
    const drawer = clients.find((c) => c.id === holder);
    if (!drawer || !turnId) return;
    const op = {
      op: "points" as const,
      seq,
      color: 1,
      size: 2 as const,
      points: [[(seq * 7) % 320, (seq * 11) % 240, Math.min(600_000, seq * STROKE_BATCH_MS)]],
    };
    sentAt.set(`${turnId}:${seq}`, performance.now());
    send(drawer, { type: "stroke", turnId, seq, ops: [op] });
    seq += 1;
  }, STROKE_BATCH_MS);
  const guesses = setInterval(() => {
    const drawer = clients.find((c) => c.id === holder);
    if (drawer && turnId) send(drawer, { type: "guess", turnId, label: "cat", confidence: 0.4 });
  }, GUESS_BROADCAST_MS);

  while (performance.now() < end) await new Promise((resolve) => setTimeout(resolve, 1000));
  clearInterval(strokes);
  clearInterval(guesses);
  for (const client of clients) client.ws.close(1000);

  const sorted = [...latencies].sort((a, b) => a - b);
  const median = percentile(sorted, 0.5);
  const p95 = percentile(sorted, 0.95);
  const seconds = (performance.now() - started) / 1000;
  const report = {
    url: wsBase,
    clients: CLIENTS,
    seconds: Math.round(seconds),
    relayedStrokes: sorted.length,
    medianMs: Number(median.toFixed(1)),
    p95Ms: Number(p95.toFixed(1)),
    incomingMessages: incoming,
    billableRequests: Math.ceil(incoming / 20) + CLIENTS,
    durationGbS: Number((seconds * 0.125).toFixed(1)),
  };
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  process.exit(median < MEDIAN_MAX_MS ? 0 : 1);
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
