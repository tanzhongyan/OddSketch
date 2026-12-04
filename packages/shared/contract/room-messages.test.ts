import { describe, expect, it } from "vitest";
import { z } from "zod";
import { serverMessageFixtures } from "./fixtures/messages";
import {
  clientMessageSchema,
  lobbyMessageSchema,
  MESSAGE_SIZE_CAPS,
  PROTOCOL_VERSION,
  parseMessage,
  readMessage,
  serverMessageSchema,
} from "./index";

const protocol = () => ({
  protocolVersion: PROTOCOL_VERSION,
  client: z.toJSONSchema(clientMessageSchema),
  server: z.toJSONSchema(serverMessageSchema),
  lobby: z.toJSONSchema(lobbyMessageSchema),
});

const typesOf = (union: { options: readonly z.ZodObject[] }) =>
  union.options.map((option) => (option.shape.type as z.ZodLiteral<string>).value);

const allTypes = () => [
  ...new Set([
    ...typesOf(clientMessageSchema),
    ...typesOf(serverMessageSchema),
    ...typesOf(lobbyMessageSchema),
  ]),
];

const TURN = "turn-1";

describe("protocol file", () => {
  it("matches the three unions, so a shape change shows up in review", async () => {
    // A failure means a union changed: decide on a PROTOCOL_VERSION bump, then run Vitest with -u.
    await expect(`${JSON.stringify(protocol(), null, 2)}\n`).toMatchFileSnapshot(
      "./room-messages.protocol.json",
    );
  });

  it("starts at version 1", () => {
    expect(PROTOCOL_VERSION).toBe(1);
  });
});

describe("message unions", () => {
  it("hold no pick-phase, pick or none-of-these message", () => {
    for (const type of allTypes()) expect(type).not.toMatch(/pick|none/);
  });

  it("give every message type a byte cap and no cap to an unknown type", () => {
    expect(Object.keys(MESSAGE_SIZE_CAPS).sort()).toEqual(allTypes().sort());
  });

  it("has the client and server types of the design", () => {
    expect(typesOf(clientMessageSchema)).toEqual([
      "ready",
      "settings",
      "start",
      "leave",
      "stroke",
      "guess",
      "submit",
      "chat",
      "sync_request",
      "power_up",
      "rename",
    ]);
    expect(typesOf(serverMessageSchema)).toContain("submit_rejected");
    expect(typesOf(serverMessageSchema)).toContain("match_credited");
    expect(typesOf(serverMessageSchema)).toContain("power_up_applied");
    expect(typesOf(serverMessageSchema)).toContain("power_up_rejected");
  });

  it("reads a snapshot from an older Worker, with no went-private flag, as not gone private", () => {
    const { wentPrivateWhenEmpty: _flag, ...older } = serverMessageFixtures.snapshot;
    const parsed = serverMessageSchema.parse(older);
    expect(parsed.type === "snapshot" && parsed.wentPrivateWhenEmpty).toBe(false);
  });
});

describe("parseMessage", () => {
  const submit = { type: "submit", turnId: TURN, label: "cup", confidence: 0 };

  it("accepts a submit with confidence 0 and rejects a null label", () => {
    expect(parseMessage(clientMessageSchema, JSON.stringify(submit))).toEqual(submit);
    const nullLabel = JSON.stringify({ ...submit, label: null });
    expect(parseMessage(clientMessageSchema, nullLabel)).toBeNull();
  });

  it("accepts a guess with a label or a cleared guess, never both or neither", () => {
    const parse = (value: object) =>
      parseMessage(clientMessageSchema, JSON.stringify({ type: "guess", turnId: TURN, ...value }));
    expect(parse({ label: "cup", confidence: 0.4 })).not.toBeNull();
    expect(parse({ cleared: true })).not.toBeNull();
    expect(parse({ label: "cup", confidence: 0.4, cleared: true })).toBeNull();
    expect(parse({ label: "cup" })).toBeNull();
    expect(parse({})).toBeNull();
  });

  it.each([
    ["bad JSON", "{"],
    ["a non-string", 42],
    ["null JSON", "null"],
    ["an array", "[]"],
    ["an unknown type", JSON.stringify({ type: "pick", label: "cup" })],
    ["an extra key", JSON.stringify({ ...submit, from: "someone" })],
  ])("returns null for %s", (_name, raw) => {
    expect(parseMessage(clientMessageSchema, raw)).toBeNull();
  });

  it("reports an oversized frame as too large before parsing it", () => {
    const chat = JSON.stringify({ type: "chat", text: "x".repeat(MESSAGE_SIZE_CAPS.chat) });
    expect(readMessage(clientMessageSchema, chat)).toEqual({ ok: false, reason: "too_large" });
    const huge = `"${"x".repeat(MESSAGE_SIZE_CAPS.snapshot)}"`;
    expect(readMessage(clientMessageSchema, huge)).toEqual({ ok: false, reason: "too_large" });
    expect(readMessage(clientMessageSchema, "{")).toEqual({ ok: false, reason: "invalid" });
  });

  it("counts bytes, not characters", () => {
    const chat = JSON.stringify({ type: "chat", text: "é".repeat(600) });
    expect(chat.length).toBeLessThan(MESSAGE_SIZE_CAPS.chat);
    expect(readMessage(clientMessageSchema, chat)).toEqual({ ok: false, reason: "too_large" });
  });
});
