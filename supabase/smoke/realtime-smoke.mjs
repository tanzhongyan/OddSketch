// Ghost Room realtime smoke test against a local Supabase (`supabase start`).
//
// It signs in N anonymous guests, joins them to one private `room:<CODE>` channel, checks that
// presence shows all N, then has one drawer broadcast stroke batches while the others measure
// delivery latency. A last check confirms RLS refuses a topic outside `room:<CODE>` and `lobby`.
//
// Run: node --env-file=.env supabase/smoke/realtime-smoke.mjs
// Needs NEXT_PUBLIC_SUPABASE_ANON_KEY (from `supabase status`); NEXT_PUBLIC_SUPABASE_URL defaults
// to the local CLI URL. Tunables: SMOKE_CLIENTS (8), SMOKE_SECONDS (20), SMOKE_INTERVAL_MS (50),
// SMOKE_REALTIME_VSN (client default; "1.0.0" forces JSON frames).
// Each run signs in N anonymous users; the local auth rate limit is 30 per hour per IP.

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const clientCount = positiveInt("SMOKE_CLIENTS", 8);
const seconds = positiveInt("SMOKE_SECONDS", 20);
const intervalMs = positiveInt("SMOKE_INTERVAL_MS", 50);
const medianBarMs = 150; // spike S2 pass bar in docs/product/tech-stack.md
// Realtime wire protocol. Unset uses the client default (2.0.0, binary frames); set "1.0.0" for
// JSON frames. Only needed with Supabase CLI older than 3.4.0 (Realtime v2.57.3 cannot decode binary).
const vsn = process.env.SMOKE_REALTIME_VSN || undefined;

if (!anonKey) {
  console.error("Set NEXT_PUBLIC_SUPABASE_ANON_KEY (shown by `supabase status`).");
  process.exit(2);
}

function positiveInt(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    console.error(`${name} must be a positive integer, got "${raw}".`);
    process.exit(2);
  }
  return value;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function roomCode() {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  return Array.from({ length: 4 }, () => letters[Math.floor(Math.random() * 26)]).join("");
}

function percentile(sorted, p) {
  if (sorted.length === 0) return Number.NaN;
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, index)];
}

async function guest(i) {
  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, storageKey: `smoke-${i}` },
    ...(vsn ? { realtime: { vsn } } : {}),
  });
  const { data, error } = await client.auth.signInAnonymously();
  if (error) throw new Error(`guest ${i}: anonymous sign-in failed: ${error.message}`);
  await client.realtime.setAuth(data.session.access_token);
  return { client, userId: data.user.id };
}

function join(client, topic, presenceKey, timeoutMs = 10_000) {
  const channel = client.channel(topic, {
    // presence.enabled is needed to receive presence state; without it presenceState() stays empty.
    config: {
      private: true,
      broadcast: { self: false },
      presence: { key: presenceKey, enabled: true },
    },
  });
  let settled = false;
  const ready = new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ status: "TIMED_OUT" }), timeoutMs);
    channel.subscribe((status, err) => {
      if (settled) {
        // A drop after the first join means the socket failed mid-run; send() then falls back to
        // REST, so latency would no longer measure the WebSocket path.
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          channelDrops++;
          lastDrop ??= err?.message ?? status;
        }
        return;
      }
      if (status === "SUBSCRIBED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        settled = true;
        clearTimeout(timer);
        resolve({ status, error: err?.message });
      }
    });
  });
  return { channel, ready };
}

let channelDrops = 0;
let lastDrop;
const topic = `room:${roomCode()}`;
const guests = [];
const results = [];
const check = (name, pass, detail) => results.push({ name, pass, detail });

try {
  console.log(
    `Supabase ${url}, channel ${topic}, ${clientCount} guests, ${seconds}s run, ` +
      `realtime protocol ${vsn ?? "client default"}`,
  );

  for (let i = 0; i < clientCount; i++) guests.push(await guest(i));
  check("anonymous sign-in", true, `${clientCount}/${clientCount} guests signed in`);

  const latencies = [];
  let delivered = 0;
  const joined = guests.map((g, i) => {
    const { channel, ready } = join(g.client, topic, g.userId);
    if (i > 0) {
      channel.on("broadcast", { event: "strokes" }, ({ payload }) => {
        latencies.push(Date.now() - payload.sentAt);
        delivered++;
      });
    }
    g.channel = channel;
    return ready;
  });
  const statuses = await Promise.all(joined);
  const subscribed = statuses.filter((s) => s.status === "SUBSCRIBED").length;
  const firstError = statuses.find((s) => s.status !== "SUBSCRIBED");
  check(
    "private channel join",
    subscribed === clientCount,
    `${subscribed}/${clientCount} subscribed` +
      (firstError ? ` (first failure: ${firstError.status} ${firstError.error ?? ""})` : ""),
  );

  await Promise.all(guests.map((g, i) => g.channel.track({ seat: i, handle: `Smoke Ghost ${i}` })));
  let seen = 0;
  for (let waited = 0; waited < 10_000; waited += 250) {
    seen = Math.min(...guests.map((g) => Object.keys(g.channel.presenceState()).length));
    if (seen >= clientCount) break;
    await sleep(250);
  }
  check("presence sync", seen === clientCount, `every guest sees ${seen}/${clientCount} present`);

  const drawer = guests[0].channel;
  let sent = 0;
  let maxPayloadBytes = 0;
  const broadcastStartAt = Date.now();
  const endAt = broadcastStartAt + seconds * 1000;
  while (Date.now() < endAt) {
    const points = Array.from({ length: 8 }, (_, k) => [k * 3, k * 2, sent * intervalMs + k]);
    const payload = { sentAt: Date.now(), seq: sent, colour: 3, size: 1, points };
    const payloadBytes = Buffer.byteLength(JSON.stringify(payload), "utf8");
    if (payloadBytes > maxPayloadBytes) maxPayloadBytes = payloadBytes;
    await drawer.send({
      type: "broadcast",
      event: "strokes",
      payload,
    });
    sent++;
    await sleep(intervalMs);
  }
  const elapsedSeconds = Math.max(0.001, (Date.now() - broadcastStartAt) / 1000);
  await sleep(1000); // let in-flight messages land

  const sorted = [...latencies].sort((a, b) => a - b);
  const median = percentile(sorted, 50);
  const p95 = percentile(sorted, 95);
  const expected = sent * (clientCount - 1);
  const eventsPerSec = sent / elapsedSeconds;
  const deliveryPct = (100 * delivered) / Math.max(1, expected);
  console.log(
    `Broadcast: ${sent} batches, events/s sent: ${eventsPerSec.toFixed(1)}, ` +
      `max payload bytes: ${maxPayloadBytes}, ${delivered}/${expected} deliveries ` +
      `(${deliveryPct.toFixed(1)}%), median ms: ${median}, p95 ${p95} ms, max ${sorted.at(-1)} ms`,
  );
  check(
    "WebSocket stayed up",
    channelDrops === 0,
    channelDrops === 0
      ? "no channel dropped during the run"
      : `${channelDrops} channel drops (first: ${lastDrop}); sends fell back to REST`,
  );
  check(
    "100% delivery",
    expected > 0 && delivered === expected,
    `${delivered}/${expected} deliveries (${deliveryPct.toFixed(1)}%)`,
  );
  check(
    `median latency < ${medianBarMs} ms`,
    sorted.length > 0 && median < medianBarMs,
    `median ${median} ms, p95 ${p95} ms over ${sorted.length} samples`,
  );

  const outsider = join(guests[0].client, "scratch:NOPE", "outsider", 5000);
  const outsiderStatus = await outsider.ready;
  check(
    "RLS refuses other topics",
    outsiderStatus.status !== "SUBSCRIBED",
    `private join to scratch:NOPE -> ${outsiderStatus.status}`,
  );
} catch (error) {
  check("run completed", false, error instanceof Error ? error.message : String(error));
} finally {
  await Promise.all(guests.map((g) => g.client.removeAllChannels()));
}

console.log("");
for (const r of results) console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name}: ${r.detail}`);
const passed = results.length > 0 && results.every((r) => r.pass);
console.log("");
console.log(passed ? "RESULT: PASS" : "RESULT: FAIL");
console.log(
  "Note: this runs against local Docker on one machine. Local latency does not prove production " +
    "latency; it covers only part of spike S2 (no real network, no free-tier quota, no 5-minute run).",
);
process.exit(passed ? 0 : 1);
