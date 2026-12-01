import { runDurableObjectAlarm } from "cloudflare:test";
import { env } from "cloudflare:workers";
import {
  CLOSE_CODES,
  createProofKey,
  MESSAGES_PER_SECOND_MAX,
  newProofNonce,
  POWERUP_PROOF_TTL_MS,
  POWERUP_VOID_PATH,
  type PowerUpId,
  purchaseProofFixture,
  signProof,
  verifyProof,
  WORKER_SECRET_HEADER,
} from "@repo/shared/contract";
import { afterEach, describe, expect, it, vi } from "vitest";
import { proofKey } from "./proof";
import { connect, initRoom, roomSettings, tick, USERS } from "./test-support";

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

let roomNo = 0;
const nextCode = () =>
  `PR${String.fromCharCode(65 + Math.floor(roomNo / 26))}${String.fromCharCode(65 + (roomNo++ % 26))}`;

/** A room in its first turn with A holding, and the void calls the app received. */
async function inTurn() {
  vi.useFakeTimers({ toFake: ["Date"] });
  const voids: { body: unknown; secret: string | null }[] = [];
  const statuses: number[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.endsWith(POWERUP_VOID_PATH)) return new Response(null, { status: 404 });
    voids.push({
      body: JSON.parse(String(init?.body)),
      secret: new Headers(init?.headers).get(WORKER_SECRET_HEADER),
    });
    return new Response(JSON.stringify({ refunded: true }), { status: statuses.shift() ?? 200 });
  });
  const code = nextCode();
  await initRoom(code, USERS.a, roomSettings({ fuseSeconds: 10 }));
  const a = await connect(code, USERS.a);
  const b = await connect(code, USERS.b);
  b.send({ type: "ready", ready: true });
  await tick();
  a.send({ type: "start" });
  const turn = await a.waitFor("turn_start");
  const stub = env.ROOM.getByName(code);
  const flush = async () => {
    await tick();
    await runDurableObjectAlarm(stub);
    await tick();
  };
  const proof = async (
    over: {
      sub?: string;
      room?: string;
      turn?: string;
      pu?: PowerUpId;
      iat?: number;
      nonce?: string;
    } = {},
    secret = env.POWERUP_PROOF_SECRET,
  ) => {
    const iat = over.iat ?? Date.now();
    return signProof(
      {
        sub: over.sub ?? USERS.a,
        room: over.room ?? code,
        turn: over.turn ?? turn.turnId,
        pu: over.pu ?? "hint",
        iat,
        exp: iat + POWERUP_PROOF_TTL_MS,
        nonce: over.nonce ?? newProofNonce(),
      },
      await createProofKey(secret),
    );
  };
  return { code, a, b, turn, voids, statuses, flush, proof };
}

describe("proofKey", () => {
  it("verifies the contract fixture vector", async () => {
    const check = await verifyProof(purchaseProofFixture.token, {
      key: await proofKey(env),
      now: purchaseProofFixture.now,
    });
    expect(check).toEqual({ ok: true, claims: purchaseProofFixture.claims });
  });
});

describe("power_up on the Room object", () => {
  it("resets the fuse to the full turn length and tells every connection", async () => {
    const t = await inTurn();
    vi.setSystemTime(Date.now() + 6000);
    t.a.send({ type: "power_up", turnId: t.turn.turnId, proof: await t.proof() });
    const applied = await t.b.waitFor("power_up_applied");
    expect(applied).toMatchObject({
      turnId: t.turn.turnId,
      playerId: USERS.a,
      powerUpId: "hint",
      fuseMs: 10_000,
    });
    const c = await connect(t.code, USERS.c);
    const snapshot = await c.waitFor("snapshot");
    expect(snapshot.turn?.powerUpUsed).toBe(true);
    expect(snapshot.fuseRemainingMs).toBe(10_000);
  });

  it("gives each failed check its reason, to the sender only, with a void call only where refundable", async () => {
    const cases: {
      reason: string;
      voided: boolean;
      build: (t: Awaited<ReturnType<typeof inTurn>>) => Promise<{ from: "a" | "b"; token: string }>;
    }[] = [
      {
        reason: "malformed",
        voided: false,
        build: async () => ({ from: "a", token: "not.a-proof" }),
      },
      {
        reason: "bad_signature",
        voided: false,
        build: async (t) => ({ from: "a", token: await t.proof({}, "another-secret") }),
      },
      {
        reason: "expired",
        voided: true,
        build: async (t) => ({
          from: "a",
          token: await t.proof({ iat: Date.now() - POWERUP_PROOF_TTL_MS - 1 }),
        }),
      },
      {
        reason: "wrong_player",
        voided: true,
        build: async (t) => ({ from: "a", token: await t.proof({ sub: USERS.b }) }),
      },
      {
        reason: "wrong_room",
        voided: true,
        build: async (t) => ({ from: "a", token: await t.proof({ room: "ZZZZ" }) }),
      },
      {
        reason: "wrong_turn",
        voided: true,
        build: async (t) => ({ from: "a", token: await t.proof({ turn: "old-turn" }) }),
      },
      {
        reason: "not_holder",
        voided: true,
        build: async (t) => ({ from: "b", token: await t.proof({ sub: USERS.b }) }),
      },
      {
        reason: "not_allowed",
        voided: true,
        build: async (t) => ({ from: "a", token: await t.proof({ pu: "extra_time" }) }),
      },
    ];
    for (const { reason, voided, build } of cases) {
      const t = await inTurn();
      const { from, token } = await build(t);
      const sender = from === "a" ? t.a : t.b;
      const other = from === "a" ? t.b : t.a;
      sender.send({ type: "power_up", turnId: t.turn.turnId, proof: token });
      expect((await sender.waitFor("power_up_rejected")).reason, reason).toBe(reason);
      expect(other.last("power_up_rejected")).toBeUndefined();
      await t.flush();
      expect(t.voids.length > 0, reason).toBe(voided);
      if (voided) {
        expect(t.voids[0]?.body).toMatchObject({ reason });
        expect(t.voids[0]?.secret).toBe(env.WORKER_SECRET);
      }
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it("refuses a second power-up in a turn with a void, and a reused nonce as replayed with none", async () => {
    const t = await inTurn();
    const nonce = newProofNonce();
    const first = await t.proof({ nonce });
    t.a.send({ type: "power_up", turnId: t.turn.turnId, proof: first });
    await t.b.waitFor("power_up_applied");
    t.a.send({ type: "power_up", turnId: t.turn.turnId, proof: first });
    expect((await t.a.waitFor("power_up_rejected")).reason).toBe("replayed");
    t.a.send({ type: "power_up", turnId: t.turn.turnId, proof: await t.proof() });
    await t.a.waitFor("power_up_rejected", (m) => m.reason === "power_up_limit");
    await t.flush();
    expect(t.voids.map((v) => (v.body as { reason: string }).reason)).toEqual(["power_up_limit"]);
  });

  it("closes a power_up flood with too_many_messages and voids each nonce once", async () => {
    const t = await inTurn();
    const token = await t.proof({ room: "ZZZZ" });
    for (let i = 0; i <= MESSAGES_PER_SECOND_MAX; i++) {
      t.a.send({ type: "power_up", turnId: t.turn.turnId, proof: token });
    }
    await tick(100);
    expect(t.a.closedWith).toBe(CLOSE_CODES.too_many_messages);
    const rejected = t.a.got.filter((m) => m.type === "power_up_rejected");
    expect(rejected.length).toBeGreaterThan(1);
    expect(rejected.length).toBeLessThan(MESSAGES_PER_SECOND_MAX + 1);
    await t.flush();
    expect(t.voids).toHaveLength(1);
  });

  it("retries a void that answers 500, then stops after a 200", async () => {
    const t = await inTurn();
    t.statuses.push(500, 200);
    t.a.send({ type: "power_up", turnId: t.turn.turnId, proof: await t.proof({ room: "ZZZZ" }) });
    await t.a.waitFor("power_up_rejected");
    await t.flush();
    expect(t.voids).toHaveLength(1);
    vi.setSystemTime(Date.now() + 2000);
    await t.flush();
    expect(t.voids).toHaveLength(2);
    vi.setSystemTime(Date.now() + 60_000);
    await t.flush();
    expect(t.voids).toHaveLength(2);
  });

  it("keeps the fuse running with no proof, and calls a proof after the burn wrong_turn with a void", async () => {
    const t = await inTurn();
    const late = await t.proof();
    vi.setSystemTime(Date.now() + 10_000);
    await t.flush();
    expect((await t.a.waitFor("turn_result")).outcome).toBe("timed_out");
    t.a.send({ type: "power_up", turnId: t.turn.turnId, proof: late });
    expect((await t.a.waitFor("power_up_rejected")).reason).toBe("wrong_turn");
    await t.flush();
    expect(t.voids.map((v) => (v.body as { reason: string }).reason)).toEqual(["wrong_turn"]);
  });
});
