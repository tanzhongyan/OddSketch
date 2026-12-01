import { describe, expect, it } from "vitest";
import type { z } from "zod";
import { requestSchema } from "../api/requests";
import {
  adminRoomViewSchema,
  clientMessageSchema,
  lobbyCardsResponseSchema,
  lobbyMessageSchema,
  matchResultBodySchema,
  matchResultResponseSchema,
  parseMessage,
  type RoutePath,
  roomInitBodySchema,
  roomInitConflictSchema,
  roomInitResponseSchema,
  roomKickBodySchema,
  routeContract,
  serverMessageSchema,
} from "../index";
import {
  clearedGuessFixture,
  clientMessageFixtures,
  lobbyMessageFixtures,
  serverMessageFixtures,
} from "./messages";
import {
  matchResultBodyFixture,
  matchResultResponseFixture,
  requestVariants,
  routeFixtures,
  workerBodyFixtures,
} from "./routes";
import { scriptedMatch } from "./scripted-match";

describe("route fixtures", () => {
  it("has one fixture for every route and no extra", () => {
    expect(Object.keys(routeFixtures).sort()).toEqual(Object.keys(routeContract).sort());
  });

  it.each(Object.keys(routeContract) as RoutePath[])("%s output parses", (path) => {
    const result = routeContract[path].output.safeParse(routeFixtures[path]);
    expect(result.success, JSON.stringify(result.error?.issues)).toBe(true);
  });

  it.each(Object.entries(requestVariants))("request variant %s parses", (_name, variant) => {
    expect(requestSchema.safeParse(variant).success).toBe(true);
  });

  it("parses every Worker body", () => {
    const schemas = {
      roomInit: roomInitBodySchema,
      roomInitResponse: roomInitResponseSchema,
      roomInitConflict: roomInitConflictSchema,
      roomKick: roomKickBodySchema,
      lobbyCards: lobbyCardsResponseSchema,
      adminRoomView: adminRoomViewSchema,
    };
    for (const [name, schema] of Object.entries(schemas)) {
      const result = schema.safeParse(workerBodyFixtures[name as keyof typeof schemas]);
      expect(result.success, `${name}: ${JSON.stringify(result.error?.issues)}`).toBe(true);
    }
  });

  it("parses the internal match-result body and answer", () => {
    expect(matchResultBodySchema.safeParse(matchResultBodyFixture).success).toBe(true);
    expect(matchResultResponseSchema.safeParse(matchResultResponseFixture).success).toBe(true);
  });

  it("rejects a route output with an extra key", () => {
    const bad = { ...routeFixtures["points.balance"], extra: 1 };
    expect(routeContract["points.balance"].output.safeParse(bad).success).toBe(false);
  });
});

describe("message fixtures", () => {
  const unions = [
    ["client", clientMessageSchema, clientMessageFixtures],
    ["server", serverMessageSchema, serverMessageFixtures],
    ["lobby", lobbyMessageSchema, lobbyMessageFixtures],
  ] as const;

  it.each(unions)(
    "has one %s fixture per message type, each parsed by the union",
    (_n, union, fixtures) => {
      const types = union.options.map(
        (option) => (option.shape.type as z.ZodLiteral<string>).value,
      );
      expect(Object.keys(fixtures).sort()).toEqual([...types].sort());
      for (const [type, message] of Object.entries(fixtures)) {
        expect(message.type).toBe(type);
        const result = union.safeParse(message);
        expect(result.success, `${type}: ${JSON.stringify(result.error?.issues)}`).toBe(true);
        expect(parseMessage(union, JSON.stringify(message))).toEqual(message);
      }
    },
  );

  it("parses the cleared guess", () => {
    expect(clientMessageSchema.safeParse(clearedGuessFixture).success).toBe(true);
  });
});

describe("scripted match", () => {
  const types = scriptedMatch.map((step) => step.message.type);

  it("parses every step and keeps steps in time order", () => {
    for (const step of scriptedMatch) {
      expect(parseMessage(serverMessageSchema, JSON.stringify(step.message))).toEqual(step.message);
    }
    const times = scriptedMatch.map((step) => step.atMs);
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it("opens with hello then a snapshot of three players", () => {
    expect(types.slice(0, 2)).toEqual(["hello", "snapshot"]);
    const snapshot = scriptedMatch[1]?.message;
    expect(snapshot?.type === "snapshot" && snapshot.players).toHaveLength(3);
  });

  it("has a timed-out turn, a category change, a rejected submit then a confirmed turn, and the end", () => {
    const outcomes = scriptedMatch.flatMap((step) =>
      step.message.type === "turn_result" ? [step.message.outcome] : [],
    );
    expect(outcomes).toEqual(["timed_out", "confirmed"]);
    expect(types).toContain("category_change");
    expect(types.indexOf("submit_rejected")).toBeLessThan(types.lastIndexOf("turn_result"));
    expect(types.slice(-2)).toEqual(["match_end", "match_credited"]);
  });
});
