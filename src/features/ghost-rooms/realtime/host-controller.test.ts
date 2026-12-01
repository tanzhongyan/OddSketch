import type { RoomSettings, UserId } from "@repo/shared/contract";
import { describe, expect, it, vi } from "vitest";
import type { Theme } from "~/features/daily-dig";
import { validateTurnStart } from "../lib/match-state";
import type {
  AnswerMsg,
  MatchEndMsg,
  MatchState,
  TurnResultMsg,
  TurnStartMsg,
} from "../schemas/messages";
import type { FakeRoom } from "../testing/fake-channel";
import { createFakeRoom } from "../testing/fake-channel";
import { createFakeClock } from "../testing/fake-clock";
import type { HostDeps, HostEvent, RecordMatchInput } from "./host-controller";
import { createHostController, rarityOrNull } from "./host-controller";
import { createRoomChannel } from "./room-channel";

function getChannel(room: FakeRoom, index: number) {
  const ch = room[index];
  if (!ch) {
    throw new Error(`Channel at index ${index} not found`);
  }
  return ch;
}

async function flushAsync(): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
}

function fixtureTheme(
  id: string,
  classes: string[] = ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"],
): Theme {
  return {
    id,
    prompt: `Prompt for ${id}`,
    classes,
    mood: "spooky",
    difficulty: "medium",
    use: "DG",
  };
}

const defaultSettings: RoomSettings = {
  category: { mode: "rotating" },
  startFuseS: 15,
  fuseShrinkS: 1,
  lives: 2,
  regainLifeAt: 300,
  maxPoints: null,
  visibility: "public",
  maxPlayers: 8,
};

function setupHostTest(customSettings: Partial<RoomSettings> = {}, customThemes?: Theme[]) {
  const clock = createFakeClock(1000);
  const room = createFakeRoom(3, ["u1", "u2", "u3"]);
  const hostChannel = createRoomChannel(getChannel(room, 0), { selfId: "u1" });
  const p2Channel = createRoomChannel(getChannel(room, 1), { selfId: "u2" });
  const p3Channel = createRoomChannel(getChannel(room, 2), { selfId: "u3" });

  let idCounter = 1;
  const newId = () => `id-${idCounter++}`;
  const random = () => 0.1;

  const themes = customThemes ?? [
    fixtureTheme("t1", [
      "apple",
      "banana",
      "cherry",
      "date",
      "elderberry",
      "fig",
      "grape",
      "honeydew",
    ]),
    fixtureTheme("t2", ["cat", "dog", "elephant", "fox", "giraffe", "horse", "iguana", "jaguar"]),
  ];

  const getRarity = vi.fn().mockImplementation(async () => 0.25);
  const recordMatch = vi.fn().mockImplementation(async (input: RecordMatchInput) => {
    const credited: Record<UserId, number> = {};
    for (const s of input.standings) {
      credited[s.id] = s.points;
    }
    return { recorded: true, credited };
  });

  const events: HostEvent[] = [];
  const emit = (e: HostEvent) => {
    events.push(e);
  };

  const deps: HostDeps = {
    channel: hostChannel,
    clock,
    random,
    newId,
    themes,
    getRarity,
    recordMatch,
    emit,
  };

  const controller = createHostController(deps);

  const startArgs = {
    hostId: "u1" as UserId,
    players: ["u1", "u2", "u3"] as UserId[],
    settings: { ...defaultSettings, ...customSettings },
    joinedAt: { u1: 100, u2: 200, u3: 300 } as Record<UserId, number>,
  };

  return {
    clock,
    room,
    hostChannel,
    p2Channel,
    p3Channel,
    events,
    getRarity,
    recordMatch,
    controller,
    deps,
    startArgs,
  };
}

describe("rarityOrNull", () => {
  it("resolves value before timeout", async () => {
    const clock = createFakeClock(0);
    const read = vi.fn().mockResolvedValue(0.42);
    const promise = rarityOrNull(read, 1000, clock);
    await expect(promise).resolves.toBe(0.42);
  });

  it("resolves null before timeout when read returns null", async () => {
    const clock = createFakeClock(0);
    const read = vi.fn().mockResolvedValue(null);
    const promise = rarityOrNull(read, 1000, clock);
    await expect(promise).resolves.toBeNull();
  });

  it("returns null when read rejects", async () => {
    const clock = createFakeClock(0);
    const read = vi.fn().mockRejectedValue(new Error("network error"));
    const promise = rarityOrNull(read, 1000, clock);
    await expect(promise).resolves.toBeNull();
  });

  it("returns null when timeout passes first", async () => {
    const clock = createFakeClock(0);
    let resolver: ((val: number | null) => void) | undefined;
    const read = vi.fn().mockImplementation(
      () =>
        new Promise<number | null>((resolve) => {
          resolver = resolve;
        }),
    );
    const promise = rarityOrNull(read, 1000, clock);
    clock.advance(1001);
    await expect(promise).resolves.toBeNull();
    if (resolver) {
      resolver(0.8);
    }
  });
});

describe("createHostController", () => {
  it("startMatch sends turn_start with fuseMs 15000, reason start, a fresh turnId and a snapshot", () => {
    const { controller, p2Channel, startArgs } = setupHostTest();
    let received: TurnStartMsg | undefined;
    p2Channel.on("turn_start", (msg) => {
      received = msg;
    });

    controller.startMatch(startArgs);

    expect(received).toBeDefined();
    if (received) {
      expect(received.reason).toBe("start");
      expect(received.fuseMs).toBe(15000);
      expect(received.turnId).toBe("id-2");
      expect(received.turnNo).toBe(1);
      expect(received.lap).toBe(0);
      expect(received.holderId).toBe("u1");
      expect(received.snapshot).toBeDefined();
      expect(received.snapshot.order).toEqual(["u1", "u2", "u3"]);
      expect(received.snapshot.phase).toBe("playing");
    }
  });

  it("accepts an answer 500 ms after the fuse and rejects one at 501 ms", async () => {
    const { controller, clock, p2Channel, startArgs } = setupHostTest();
    let turnStart: TurnStartMsg | undefined;
    p2Channel.on("turn_start", (msg) => {
      turnStart = msg;
    });

    controller.startMatch(startArgs);
    if (!turnStart) throw new Error("Expected turn_start");

    const answerLabel = turnStart.theme.classes[0] ?? "apple";
    const answerMsg: AnswerMsg = {
      v: 1,
      from: "u1",
      matchId: turnStart.matchId,
      turnId: turnStart.turnId,
      label: answerLabel,
      confidence: 0.9,
    };

    let turnResult: TurnResultMsg | undefined;
    p2Channel.on("turn_result", (msg) => {
      turnResult = msg;
    });

    // 500 ms after fuse: elapsed is exactly 15500 ms
    const baseTime = clock.now();
    const nowSpy = vi.spyOn(clock, "now").mockReturnValue(baseTime + 15500);

    controller.onAnswer(answerMsg);
    nowSpy.mockRestore();
    await flushAsync();

    expect(turnResult).toBeDefined();
    if (turnResult) {
      expect(turnResult.outcome.kind).toBe("accepted");
    }

    // Fresh setup where elapsed is 15501 ms (501 ms after fuse)
    const env2 = setupHostTest();
    let turnStart2: TurnStartMsg | undefined;
    env2.p2Channel.on("turn_start", (msg) => {
      turnStart2 = msg;
    });
    env2.controller.startMatch(env2.startArgs);
    if (!turnStart2) throw new Error("Expected turn_start2");

    let turnResult2: TurnResultMsg | undefined;
    env2.p2Channel.on("turn_result", (msg) => {
      turnResult2 = msg;
    });

    const answerLabel2 = turnStart2.theme.classes[0] ?? "apple";
    const answerMsg2: AnswerMsg = {
      v: 1,
      from: "u1",
      matchId: turnStart2.matchId,
      turnId: turnStart2.turnId,
      label: answerLabel2,
      confidence: 0.9,
    };

    const baseTime2 = env2.clock.now();
    const nowSpy2 = vi.spyOn(env2.clock, "now").mockReturnValue(baseTime2 + 15501);
    env2.controller.onAnswer(answerMsg2);
    nowSpy2.mockRestore();
    await flushAsync();

    // At 15501 ms, elapsed is > fuseMs + 500 so decideAnswer rejected it
    expect(turnResult2).toBeUndefined();
  });

  it("a valid answer sends turn_result accepted with 100 plus the rarity bonus and a tombstone", async () => {
    const { controller, p2Channel, startArgs, getRarity } = setupHostTest();
    // share 0.25 -> rarityBonus(0.25) = round(200 * (1 - 0.25)) = 150
    getRarity.mockResolvedValue(0.25);

    let turnStart: TurnStartMsg | undefined;
    p2Channel.on("turn_start", (msg) => {
      turnStart = msg;
    });

    controller.startMatch(startArgs);
    if (!turnStart) throw new Error("Expected turn_start");

    let turnResult: TurnResultMsg | undefined;
    p2Channel.on("turn_result", (msg) => {
      turnResult = msg;
    });

    const label = turnStart.theme.classes[0] ?? "banana";
    controller.onAnswer({
      v: 1,
      from: "u1",
      matchId: turnStart.matchId,
      turnId: turnStart.turnId,
      label,
      confidence: 0.85,
    });

    await flushAsync();

    expect(turnResult).toBeDefined();
    if (turnResult) {
      expect(turnResult.outcome).toEqual({
        kind: "accepted",
        label,
        confidence: 0.85,
        basePoints: 100,
        bonus: 150,
      });
      expect(turnResult.tombstone).toBe(label);
      expect(turnResult.points.u1).toBe(250);
    }
  });

  it("the same answer twice scores once", async () => {
    const { controller, p2Channel, startArgs } = setupHostTest();
    let turnStart: TurnStartMsg | undefined;
    p2Channel.on("turn_start", (msg) => {
      turnStart = msg;
    });

    controller.startMatch(startArgs);
    if (!turnStart) throw new Error("Expected turn_start");

    const results: TurnResultMsg[] = [];
    p2Channel.on("turn_result", (msg) => {
      results.push(msg);
    });

    const msg: AnswerMsg = {
      v: 1,
      from: "u1",
      matchId: turnStart.matchId,
      turnId: turnStart.turnId,
      label: turnStart.theme.classes[0] ?? "cherry",
      confidence: 0.8,
    };

    controller.onAnswer(msg);
    controller.onAnswer(msg);
    await flushAsync();

    expect(results).toHaveLength(1);
  });

  it("a second answer for a decided turn is ignored", async () => {
    const { controller, p2Channel, startArgs } = setupHostTest();
    let turnStart: TurnStartMsg | undefined;
    p2Channel.on("turn_start", (msg) => {
      turnStart = msg;
    });

    controller.startMatch(startArgs);
    if (!turnStart) throw new Error("Expected turn_start");

    const results: TurnResultMsg[] = [];
    p2Channel.on("turn_result", (msg) => {
      results.push(msg);
    });

    const label1 = turnStart.theme.classes[0] ?? "apple";
    const label2 = turnStart.theme.classes[1] ?? "banana";

    controller.onAnswer({
      v: 1,
      from: "u1",
      matchId: turnStart.matchId,
      turnId: turnStart.turnId,
      label: label1,
      confidence: 0.9,
    });
    controller.onAnswer({
      v: 1,
      from: "u1",
      matchId: turnStart.matchId,
      turnId: turnStart.turnId,
      label: label2,
      confidence: 0.95,
    });
    await flushAsync();

    expect(results).toHaveLength(1);
    const firstResult = results[0];
    if (firstResult && firstResult.outcome.kind === "accepted") {
      expect(firstResult.outcome.label).toBe(label1);
    }
  });

  it("a burnt fuse takes a life, and the next turn_start follows after 3000 ms", async () => {
    const { controller, clock, p2Channel, startArgs } = setupHostTest();
    const turnStarts: TurnStartMsg[] = [];
    p2Channel.on("turn_start", (msg) => {
      turnStarts.push(msg);
    });

    let turnResult: TurnResultMsg | undefined;
    p2Channel.on("turn_result", (msg) => {
      turnResult = msg;
    });

    controller.startMatch(startArgs);
    expect(turnStarts).toHaveLength(1);

    // Fuse 15000 + 500 = 15500 ms
    clock.advance(15500);

    expect(turnResult).toBeDefined();
    if (turnResult) {
      expect(turnResult.outcome.kind).toBe("burnt");
      expect(turnResult.lives.u1).toBe(1);
    }

    // 3000 ms pause before next turn
    clock.advance(2999);
    expect(turnStarts).toHaveLength(1);

    clock.advance(1);
    expect(turnStarts).toHaveLength(2);
    const secondTurn = turnStarts[1];
    if (secondTurn) {
      expect(secondTurn.turnNo).toBe(2);
      expect(secondTurn.holderId).toBe("u2");
      expect(secondTurn.reason).toBe("next");
    }
  });

  it("the fuse shrinks by 1 s after a full lap", async () => {
    // 2 players: lap increments after both have had a turn
    const { controller, clock, p2Channel, startArgs } = setupHostTest({
      maxPlayers: 2,
    });
    startArgs.players = ["u1", "u2"];
    startArgs.joinedAt = { u1: 100, u2: 200 };

    const turnStarts: TurnStartMsg[] = [];
    p2Channel.on("turn_start", (msg) => {
      turnStarts.push(msg);
    });

    controller.startMatch(startArgs);
    // Turn 1 (u1, lap 0)
    expect(turnStarts[0]?.fuseMs).toBe(15000);
    expect(turnStarts[0]?.lap).toBe(0);

    // Burn turn 1
    clock.advance(15500);
    // Pause 3000
    clock.advance(3000);

    // Turn 2 (u2, lap 0)
    expect(turnStarts[1]?.fuseMs).toBe(15000);
    expect(turnStarts[1]?.lap).toBe(0);

    // Burn turn 2
    clock.advance(15500);
    // Pause 3000
    clock.advance(3000);

    // Turn 3 (wrapped to u1, lap 1) -> fuse shrinks by 1 s (1000 ms)
    expect(turnStarts[2]?.fuseMs).toBe(14000);
    expect(turnStarts[2]?.lap).toBe(1);
  });

  it("a null rarity, a rejected read and a read slower than 1000 ms all give bonus 0 and the answer still counts", async () => {
    // Test 1: null rarity
    const env1 = setupHostTest();
    env1.getRarity.mockResolvedValue(null);
    let start1: TurnStartMsg | undefined;
    env1.p2Channel.on("turn_start", (msg) => {
      start1 = msg;
    });
    env1.controller.startMatch(env1.startArgs);
    if (!start1) throw new Error("Expected start1");

    let result1: TurnResultMsg | undefined;
    env1.p2Channel.on("turn_result", (msg) => {
      result1 = msg;
    });
    const label1 = start1.theme.classes[0] ?? "apple";
    env1.controller.onAnswer({
      v: 1,
      from: "u1",
      matchId: start1.matchId,
      turnId: start1.turnId,
      label: label1,
      confidence: 0.9,
    });
    await flushAsync();

    expect(result1?.outcome).toEqual({
      kind: "accepted",
      label: label1,
      confidence: 0.9,
      basePoints: 100,
      bonus: 0,
    });

    // Test 2: rejected read
    const env2 = setupHostTest();
    env2.getRarity.mockRejectedValue(new Error("network failure"));
    let start2: TurnStartMsg | undefined;
    env2.p2Channel.on("turn_start", (msg) => {
      start2 = msg;
    });
    env2.controller.startMatch(env2.startArgs);
    if (!start2) throw new Error("Expected start2");

    let result2: TurnResultMsg | undefined;
    env2.p2Channel.on("turn_result", (msg) => {
      result2 = msg;
    });
    const label2 = start2.theme.classes[0] ?? "banana";
    env2.controller.onAnswer({
      v: 1,
      from: "u1",
      matchId: start2.matchId,
      turnId: start2.turnId,
      label: label2,
      confidence: 0.9,
    });
    await flushAsync();

    expect(result2?.outcome).toEqual({
      kind: "accepted",
      label: label2,
      confidence: 0.9,
      basePoints: 100,
      bonus: 0,
    });

    // Test 3: read slower than 1000 ms
    const env3 = setupHostTest();
    env3.getRarity.mockImplementation(
      () =>
        new Promise<number | null>((resolve) => {
          env3.clock.setTimeout(() => resolve(0.1), 1500);
        }),
    );
    let start3: TurnStartMsg | undefined;
    env3.p2Channel.on("turn_start", (msg) => {
      start3 = msg;
    });
    env3.controller.startMatch(env3.startArgs);
    if (!start3) throw new Error("Expected start3");

    let result3: TurnResultMsg | undefined;
    env3.p2Channel.on("turn_result", (msg) => {
      result3 = msg;
    });
    const label3 = start3.theme.classes[0] ?? "cherry";
    env3.controller.onAnswer({
      v: 1,
      from: "u1",
      matchId: start3.matchId,
      turnId: start3.turnId,
      label: label3,
      confidence: 0.9,
    });
    // Advance clock past 1000 ms timeout for rarity read
    env3.clock.advance(1001);
    await flushAsync();

    expect(result3?.outcome).toEqual({
      kind: "accepted",
      label: label3,
      confidence: 0.9,
      basePoints: 100,
      bonus: 0,
    });
  });

  it("max points ends the match with winner, reason max_points, and calls recordMatch once", async () => {
    // maxPoints must be in range [500, 5000] per roomSettingsSchema
    const { controller, clock, p2Channel, startArgs, recordMatch } = setupHostTest({
      maxPoints: 500,
    });

    const turnStarts: TurnStartMsg[] = [];
    p2Channel.on("turn_start", (msg) => {
      turnStarts.push(msg);
    });

    let matchEnd: MatchEndMsg | undefined;
    p2Channel.on("match_end", (msg) => {
      matchEnd = msg;
    });

    controller.startMatch(startArgs);
    const turn1 = turnStarts[0];
    if (!turn1) throw new Error("Expected turn 1");

    // u1 answers on turn 1: 100 + 150 = 250 points
    controller.onAnswer({
      v: 1,
      from: "u1",
      matchId: turn1.matchId,
      turnId: turn1.turnId,
      label: turn1.theme.classes[0] ?? "apple",
      confidence: 0.9,
    });
    await flushAsync();

    // Advance 3000 ms to turn 2 (u2)
    clock.advance(3000);
    // Burn u2's turn
    clock.advance(15500);
    // Advance 3000 ms to turn 3 (u3)
    clock.advance(3000);
    // Burn u3's turn
    clock.advance(15500);
    // Advance 3000 ms to turn 4 (u1 again)
    clock.advance(3000);

    const turn4 = turnStarts[3];
    if (!turn4) throw new Error("Expected turn 4");
    expect(turn4.holderId).toBe("u1");

    // u1 answers on turn 4: another 250 points -> total 500 points! Reaches maxPoints (500)
    controller.onAnswer({
      v: 1,
      from: "u1",
      matchId: turn4.matchId,
      turnId: turn4.turnId,
      label: turn4.theme.classes[0] ?? "banana",
      confidence: 0.9,
    });
    await flushAsync();

    expect(matchEnd).toBeDefined();
    if (matchEnd) {
      expect(matchEnd.reason).toBe("max_points");
      expect(matchEnd.winnerId).toBe("u1");
    }

    expect(recordMatch).toHaveBeenCalledTimes(1);
    expect(recordMatch).toHaveBeenCalledWith(
      expect.objectContaining({
        matchId: turn1.matchId,
        winnerId: "u1",
      }),
    );
  });

  it("one remaining player ends last_standing and calls recordMatch with the winner first in standings", async () => {
    const { controller, clock, p2Channel, startArgs, recordMatch } = setupHostTest({
      lives: 1,
    });

    let matchEnd: MatchEndMsg | undefined;
    p2Channel.on("match_end", (msg) => {
      matchEnd = msg;
    });

    let currentTurn: TurnStartMsg | undefined;
    p2Channel.on("turn_start", (msg) => {
      currentTurn = msg;
    });

    controller.startMatch(startArgs);
    if (!currentTurn) throw new Error("Expected turn 1");

    // u1 answers correctly: u1 gets points
    controller.onAnswer({
      v: 1,
      from: "u1",
      matchId: currentTurn.matchId,
      turnId: currentTurn.turnId,
      label: currentTurn.theme.classes[0] ?? "apple",
      confidence: 0.9,
    });
    await flushAsync();

    // Advance 3000 ms to turn 2 (holder u2)
    clock.advance(3000);
    if (!currentTurn) throw new Error("Expected turn 2");
    expect(currentTurn.holderId).toBe("u2");

    // u2 burns fuse and loses their only life -> u2 out
    clock.advance(15500);

    // Advance 3000 ms to turn 3 (holder u3)
    clock.advance(3000);
    if (!currentTurn) throw new Error("Expected turn 3");
    expect(currentTurn.holderId).toBe("u3");

    // u3 burns fuse and loses their only life -> u3 out
    clock.advance(15500);

    // Now only u1 remains!
    expect(matchEnd).toBeDefined();
    if (matchEnd) {
      expect(matchEnd.reason).toBe("last_standing");
      expect(matchEnd.winnerId).toBe("u1");
      expect(matchEnd.standings[0]?.id).toBe("u1");
    }

    expect(recordMatch).toHaveBeenCalledTimes(1);
    const callInput = recordMatch.mock.calls[0]?.[0];
    expect(callInput?.winnerId).toBe("u1");
    expect(callInput?.standings[0]?.id).toBe("u1");
  });

  it("nobody left ends nobody_left and recordMatch is never called, and no timer is left pending", () => {
    const { controller, clock, p2Channel, recordMatch } = setupHostTest();

    let matchEnd: MatchEndMsg | undefined;
    p2Channel.on("match_end", (msg) => {
      matchEnd = msg;
    });

    const stateWithNobodyLeft: MatchState = {
      matchId: "m1",
      settings: defaultSettings,
      hostId: "u1",
      order: ["u1", "u2", "u3"],
      players: {
        u1: { id: "u1", lives: 0, points: 0, answers: 0, out: true, outReason: "lives" },
        u2: { id: "u2", lives: 0, points: 0, answers: 0, out: true, outReason: "left" },
        u3: { id: "u3", lives: 0, points: 0, answers: 0, out: true, outReason: "left" },
      },
      lap: 0,
      turnNo: 1,
      turnId: "t1",
      holderId: "u1",
      theme: {
        id: "t1",
        prompt: "Prompt for t1",
        classes: ["apple", "banana", "cherry", "date", "elderberry", "fig", "grape", "honeydew"],
      },
      themeSeed: 12345,
      tombstones: [],
      phase: "playing",
    };

    controller.takeOver(stateWithNobodyLeft, { u1: 100, u2: 200, u3: 300 });

    expect(matchEnd).toBeDefined();
    if (matchEnd) {
      expect(matchEnd.reason).toBe("nobody_left");
      expect(matchEnd.winnerId).toBeNull();
    }

    expect(recordMatch).not.toHaveBeenCalled();

    // Advance clock: no timers should fire or produce any more events
    clock.advance(60000);
    expect(recordMatch).not.toHaveBeenCalled();
  });

  it("onPlayerOut mid-turn re-checks the end at once, not at the turn boundary", () => {
    // 2 players match: u1 and u2.
    const { controller, clock, p2Channel, startArgs, recordMatch } = setupHostTest({
      maxPlayers: 2,
    });
    startArgs.players = ["u1", "u2"];
    startArgs.joinedAt = { u1: 100, u2: 200 };

    let matchEnd: MatchEndMsg | undefined;
    p2Channel.on("match_end", (msg) => {
      matchEnd = msg;
    });

    controller.startMatch(startArgs);
    expect(matchEnd).toBeUndefined();

    // Mid-turn at 5000 ms: u2 drops out
    clock.advance(5000);
    controller.onPlayerOut("u2");

    // Match ends immediately as last_standing, without waiting for the 15500 ms fuse
    expect(matchEnd).toBeDefined();
    if (matchEnd) {
      expect(matchEnd.reason).toBe("last_standing");
      expect(matchEnd.winnerId).toBe("u1");
    }
    expect(recordMatch).toHaveBeenCalledTimes(1);
  });

  it("a disconnected holder's fuse burns out normally", () => {
    // 3 players: u1, u2, u3. u1 is holder.
    const { controller, clock, p2Channel, startArgs } = setupHostTest();

    let matchEnd: MatchEndMsg | undefined;
    p2Channel.on("match_end", (msg) => {
      matchEnd = msg;
    });

    let turnResult: TurnResultMsg | undefined;
    p2Channel.on("turn_result", (msg) => {
      turnResult = msg;
    });

    controller.startMatch(startArgs);

    // Holder u1 drops out mid-turn at 2000 ms
    clock.advance(2000);
    controller.onPlayerOut("u1");

    // 2 players remain (u2, u3), so match has NOT ended
    expect(matchEnd).toBeUndefined();
    expect(turnResult).toBeUndefined();

    // Advance remaining fuse time (15500 - 2000 = 13500 ms)
    clock.advance(13500);

    // Holder's turn burns out normally
    expect(turnResult).toBeDefined();
    if (turnResult) {
      expect(turnResult.outcome.kind).toBe("burnt");
      expect(turnResult.holderId).toBe("u1");
    }
  });

  it("takeOver sends turn_start reason takeover, same holder, same theme, new turnId, fresh fuse", () => {
    const { controller, startArgs } = setupHostTest();
    controller.startMatch(startArgs);

    // Simulate another host taking over
    const env2 = setupHostTest();
    let takeoverMsg: TurnStartMsg | undefined;
    env2.p2Channel.on("turn_start", (msg) => {
      takeoverMsg = msg;
    });

    // Create a mock state to take over
    const stateToTakeOver: MatchState = {
      matchId: "m1",
      settings: defaultSettings,
      hostId: "u1" as UserId,
      order: ["u1", "u2", "u3"] as UserId[],
      players: {
        u1: { id: "u1", lives: 2, points: 100, answers: 1, out: false },
        u2: { id: "u2", lives: 2, points: 50, answers: 0, out: false },
        u3: { id: "u3", lives: 2, points: 0, answers: 0, out: false },
      },
      lap: 1,
      turnNo: 4,
      turnId: "old-turn-id",
      holderId: "u2" as UserId,
      theme: {
        id: "t1",
        prompt: "Prompt for t1",
        classes: ["apple", "banana", "cherry", "date", "elderberry", "fig", "grape", "honeydew"],
      },
      themeSeed: 12345,
      tombstones: ["apple"],
      phase: "playing" as const,
    };

    env2.controller.takeOver(stateToTakeOver, { u1: 100, u2: 200, u3: 300 });

    expect(takeoverMsg).toBeDefined();
    if (takeoverMsg) {
      expect(takeoverMsg.reason).toBe("takeover");
      expect(takeoverMsg.holderId).toBe("u2");
      expect(takeoverMsg.theme.id).toBe("t1");
      expect(takeoverMsg.turnId).not.toBe("old-turn-id");
      expect(takeoverMsg.lap).toBe(1);
      // fuse for lap 1 with startFuseS=15, fuseShrinkS=1 is 14000
      expect(takeoverMsg.fuseMs).toBe(14000);
    }
  });

  it("recordMatch failing twice then succeeding is called 3 times at 1 s and 2 s", async () => {
    const { controller, clock, startArgs, recordMatch, events } = setupHostTest({
      maxPlayers: 2,
    });
    startArgs.players = ["u1", "u2"];
    startArgs.joinedAt = { u1: 100, u2: 200 };

    let calls = 0;
    recordMatch.mockImplementation(async () => {
      calls++;
      if (calls < 3) {
        throw new Error(`Failure ${calls}`);
      }
      return { recorded: true, credited: { u1: 100 } };
    });

    controller.startMatch(startArgs);

    // End match via onPlayerOut("u2") -> u1 is last standing winner
    controller.onPlayerOut("u2");
    await flushAsync();

    // Call 1 failed immediately at t=0
    expect(calls).toBe(1);

    // Advance 1000 ms -> Call 2 (fails)
    clock.advance(1000);
    await flushAsync();
    expect(calls).toBe(2);

    // Advance 2000 ms -> Call 3 (succeeds)
    clock.advance(2000);
    await flushAsync();
    expect(calls).toBe(3);

    expect(events).toContainEqual({
      type: "recorded",
      credited: { u1: 100 },
    });
  });

  it("recordMatch failing 4 times emits record_failed and retryRecord calls it once more", async () => {
    const { controller, clock, startArgs, recordMatch, events } = setupHostTest({
      maxPlayers: 2,
    });
    startArgs.players = ["u1", "u2"];
    startArgs.joinedAt = { u1: 100, u2: 200 };

    recordMatch.mockRejectedValue(new Error("always fail"));

    controller.startMatch(startArgs);

    // End match via onPlayerOut("u2") -> u1 is last standing winner
    controller.onPlayerOut("u2");
    await flushAsync();

    // Initial call (call 1)
    expect(recordMatch).toHaveBeenCalledTimes(1);

    // Retry 1 after 1000 ms (call 2)
    clock.advance(1000);
    await flushAsync();
    expect(recordMatch).toHaveBeenCalledTimes(2);

    // Retry 2 after 2000 ms (call 3)
    clock.advance(2000);
    await flushAsync();
    expect(recordMatch).toHaveBeenCalledTimes(3);

    // Retry 3 after 4000 ms (call 4)
    clock.advance(4000);
    await flushAsync();
    expect(recordMatch).toHaveBeenCalledTimes(4);

    expect(events).toContainEqual({ type: "record_failed" });

    // Now retryRecord calls it once more
    recordMatch.mockResolvedValueOnce({ recorded: true, credited: { u1: 100 } });
    controller.retryRecord();
    await flushAsync();

    expect(recordMatch).toHaveBeenCalledTimes(5);
    expect(events).toContainEqual({
      type: "recorded",
      credited: { u1: 100 },
    });
  });

  it("an exhausted fixed theme draws the next turn from the rotating pool; a fully tombstoned pool ends pool_exhausted with the top of the standings as winner and records it", async () => {
    // 2 themes: t1 has 8 classes, t2 has 8 classes
    const t1 = fixtureTheme("t1", ["a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8"]);
    const t2 = fixtureTheme("t2", ["b1", "b2", "b3", "b4", "b5", "b6", "b7", "b8"]);

    const { controller, clock, p2Channel, startArgs } = setupHostTest(
      {
        category: { mode: "fixed", themeId: "t1" },
      },
      [t1, t2],
    );

    let currentTurn: TurnStartMsg | undefined;
    p2Channel.on("turn_start", (msg) => {
      currentTurn = msg;
    });

    controller.startMatch(startArgs);
    if (!currentTurn) throw new Error("Expected turn 1");
    expect(currentTurn.theme.id).toBe("t1");

    // Answer a1 on turn 1
    controller.onAnswer({
      v: 1,
      from: currentTurn.holderId,
      matchId: currentTurn.matchId,
      turnId: currentTurn.turnId,
      label: "a1",
      confidence: 0.9,
    });
    await flushAsync();

    // Advance 3000 ms -> turn 2 is still t1 (since a2..a8 remain)
    clock.advance(3000);
    expect(currentTurn.theme.id).toBe("t1");

    // Take over with a state where t1 is completely tombstoned, and t2 has only b8 left
    const stateWithT1Exhausted: MatchState = {
      matchId: "m1",
      settings: { ...defaultSettings, category: { mode: "fixed" as const, themeId: "t1" } },
      hostId: "u1" as UserId,
      order: ["u1", "u2", "u3"] as UserId[],
      players: {
        u1: { id: "u1", lives: 2, points: 200, answers: 2, out: false },
        u2: { id: "u2", lives: 2, points: 100, answers: 1, out: false },
        u3: { id: "u3", lives: 2, points: 0, answers: 0, out: false },
      },
      lap: 0,
      turnNo: 8,
      turnId: "t-turn",
      holderId: "u1" as UserId,
      theme: {
        id: "t1",
        prompt: "Prompt for t1",
        classes: [...t1.classes],
      },
      themeSeed: 12345,
      tombstones: [...t1.classes, "b1", "b2", "b3", "b4", "b5", "b6", "b7"],
      phase: "playing" as const,
    };

    const env2 = setupHostTest({ category: { mode: "fixed", themeId: "t1" } }, [t1, t2]);

    let env2Turn: TurnStartMsg | undefined;
    env2.p2Channel.on("turn_start", (msg) => {
      env2Turn = msg;
    });

    let env2End: MatchEndMsg | undefined;
    env2.p2Channel.on("match_end", (msg) => {
      env2End = msg;
    });

    // Start with state where t1 is exhausted, but t2 has b8 left
    env2.controller.takeOver(stateWithT1Exhausted, { u1: 100, u2: 200, u3: 300 });

    // Burn the turn
    env2.clock.advance(15500);
    // Pause 3000 ms -> next turn is picked
    env2.clock.advance(3000);

    // Fixed theme t1 was exhausted, so it drew from rotating pool: t2!
    expect(env2Turn?.theme.id).toBe("t2");
    if (!env2Turn) throw new Error("Expected turn from t2");

    // Now answer the very last remaining class across the whole pool: b8
    env2.controller.onAnswer({
      v: 1,
      from: env2Turn.holderId,
      matchId: env2Turn.matchId,
      turnId: env2Turn.turnId,
      label: "b8",
      confidence: 0.95,
    });
    await flushAsync();

    // Now all classes in both t1 and t2 are tombstoned -> pool_exhausted!
    expect(env2End).toBeDefined();
    if (env2End) {
      expect(env2End.reason).toBe("pool_exhausted");
      expect(env2End.winnerId).toBe("u2");
    }
    expect(env2.recordMatch).toHaveBeenCalledTimes(1);
    expect(env2.recordMatch).toHaveBeenCalledWith(
      expect.objectContaining({
        winnerId: "u2",
      }),
    );
  });

  it("takeOver with hostId replaces snapshot.hostId and builds subsequent turn_result from it", async () => {
    const env = setupHostTest();
    // Create a controller whose channel selfId is u2
    const u2Controller = createHostController({
      ...env.deps,
      channel: env.p2Channel,
    });

    let takeoverMsg: TurnStartMsg | undefined;
    env.p3Channel.on("turn_start", (msg) => {
      takeoverMsg = msg;
    });
    let resultMsg: TurnResultMsg | undefined;
    env.p3Channel.on("turn_result", (msg) => {
      resultMsg = msg;
    });

    const copy: MatchState = {
      matchId: "m1",
      settings: defaultSettings,
      hostId: "u1" as UserId,
      order: ["u1", "u2", "u3"] as UserId[],
      players: {
        u1: { id: "u1", lives: 2, points: 100, answers: 1, out: false },
        u2: { id: "u2", lives: 2, points: 50, answers: 0, out: false },
        u3: { id: "u3", lives: 2, points: 0, answers: 0, out: false },
      },
      lap: 0,
      turnNo: 2,
      turnId: "old-turn-id",
      holderId: "u2" as UserId,
      theme: {
        id: "t1",
        prompt: "Prompt for t1",
        classes: ["apple", "banana", "cherry", "date", "elderberry", "fig", "grape", "honeydew"],
      },
      themeSeed: 12345,
      tombstones: ["apple"],
      phase: "playing",
    };

    u2Controller.takeOver(copy, { u1: 100, u2: 200, u3: 300 }, { hostId: "u2" });

    expect(takeoverMsg).toBeDefined();
    expect(takeoverMsg?.snapshot.hostId).toBe("u2");

    if (!takeoverMsg) throw new Error("Expected takeoverMsg");

    u2Controller.onAnswer({
      v: 1,
      from: "u2",
      matchId: takeoverMsg.matchId,
      turnId: takeoverMsg.turnId,
      label: "banana",
      confidence: 0.9,
    });
    await flushAsync();

    expect(resultMsg).toBeDefined();
    expect(resultMsg?.from).toBe("u2");
    expect(resultMsg?.outcome.kind).toBe("accepted");
  });

  it("takeOver with turnDecided true starts the next turn with reason next instead of replaying", () => {
    const env = setupHostTest();
    const u2Controller = createHostController({
      ...env.deps,
      channel: env.p2Channel,
    });

    let takeoverMsg: TurnStartMsg | undefined;
    env.p3Channel.on("turn_start", (msg) => {
      takeoverMsg = msg;
    });

    const copyAfterTurnResult: MatchState = {
      matchId: "m1",
      settings: defaultSettings,
      hostId: "u1" as UserId,
      order: ["u1", "u2", "u3"] as UserId[],
      players: {
        u1: { id: "u1", lives: 2, points: 250, answers: 1, out: false },
        u2: { id: "u2", lives: 2, points: 0, answers: 0, out: false },
        u3: { id: "u3", lives: 2, points: 0, answers: 0, out: false },
      },
      lap: 0,
      turnNo: 3,
      turnId: "decided-turn-id",
      holderId: "u3" as UserId,
      theme: {
        id: "t1",
        prompt: "Prompt for t1",
        classes: ["apple", "banana", "cherry", "date", "elderberry", "fig", "grape", "honeydew"],
      },
      themeSeed: 12345,
      tombstones: ["apple"],
      phase: "playing",
    };

    // u3 was the last player in order, so nextHolder wraps back to u1 and increments lap to 1
    u2Controller.takeOver(
      copyAfterTurnResult,
      { u1: 100, u2: 200, u3: 300 },
      { hostId: "u2", turnDecided: true },
    );

    expect(takeoverMsg).toBeDefined();
    if (takeoverMsg) {
      expect(takeoverMsg.reason).toBe("next");
      expect(takeoverMsg.holderId).toBe("u1");
      expect(takeoverMsg.turnNo).toBe(4);
      expect(takeoverMsg.lap).toBe(1);
      expect(takeoverMsg.fuseMs).toBe(14000);
      expect(takeoverMsg.turnId).not.toBe("decided-turn-id");
      expect(takeoverMsg.snapshot.hostId).toBe("u2");
      expect(validateTurnStart(copyAfterTurnResult, takeoverMsg)).toBe(true);
    }
  });

  it("takeOver with turnDecided true ends the match if an end condition is already met", () => {
    const env = setupHostTest({ maxPoints: 500 });
    const u2Controller = createHostController({
      ...env.deps,
      channel: env.p2Channel,
    });

    let takeoverMsg: TurnStartMsg | undefined;
    env.p3Channel.on("turn_start", (msg) => {
      takeoverMsg = msg;
    });
    let matchEndMsg: MatchEndMsg | undefined;
    env.p3Channel.on("match_end", (msg) => {
      matchEndMsg = msg;
    });

    const copyAtMaxPoints: MatchState = {
      matchId: "m1",
      settings: { ...defaultSettings, maxPoints: 500 },
      hostId: "u1" as UserId,
      order: ["u1", "u2", "u3"] as UserId[],
      players: {
        u1: { id: "u1", lives: 2, points: 500, answers: 2, out: false },
        u2: { id: "u2", lives: 2, points: 0, answers: 0, out: false },
        u3: { id: "u3", lives: 2, points: 0, answers: 0, out: false },
      },
      lap: 0,
      turnNo: 4,
      turnId: "decided-turn-id",
      holderId: "u1" as UserId,
      theme: {
        id: "t1",
        prompt: "Prompt for t1",
        classes: ["apple", "banana", "cherry", "date", "elderberry", "fig", "grape", "honeydew"],
      },
      themeSeed: 12345,
      tombstones: ["apple", "banana"],
      phase: "playing",
    };

    u2Controller.takeOver(
      copyAtMaxPoints,
      { u1: 100, u2: 200, u3: 300 },
      { hostId: "u2", turnDecided: true },
    );

    expect(takeoverMsg).toBeUndefined();
    expect(matchEndMsg).toBeDefined();
    expect(matchEndMsg?.reason).toBe("max_points");
    expect(matchEndMsg?.winnerId).toBe("u1");
    expect(matchEndMsg?.from).toBe("u2");
  });

  it("takeOver with turnDecided false keeps the same holder, theme, turnNo, and lap", () => {
    const env = setupHostTest();
    const u2Controller = createHostController({
      ...env.deps,
      channel: env.p2Channel,
    });

    let takeoverMsg: TurnStartMsg | undefined;
    env.p3Channel.on("turn_start", (msg) => {
      takeoverMsg = msg;
    });

    const copyMidTurn: MatchState = {
      matchId: "m1",
      settings: defaultSettings,
      hostId: "u1" as UserId,
      order: ["u1", "u2", "u3"] as UserId[],
      players: {
        u1: { id: "u1", lives: 2, points: 100, answers: 1, out: false },
        u2: { id: "u2", lives: 2, points: 0, answers: 0, out: false },
        u3: { id: "u3", lives: 2, points: 0, answers: 0, out: false },
      },
      lap: 1,
      turnNo: 4,
      turnId: "mid-turn-id",
      holderId: "u2" as UserId,
      theme: {
        id: "t1",
        prompt: "Prompt for t1",
        classes: ["apple", "banana", "cherry", "date", "elderberry", "fig", "grape", "honeydew"],
      },
      themeSeed: 12345,
      tombstones: ["apple"],
      phase: "playing",
    };

    u2Controller.takeOver(
      copyMidTurn,
      { u1: 100, u2: 200, u3: 300 },
      { hostId: "u2", turnDecided: false },
    );

    expect(takeoverMsg).toBeDefined();
    if (takeoverMsg) {
      expect(takeoverMsg.reason).toBe("takeover");
      expect(takeoverMsg.holderId).toBe("u2");
      expect(takeoverMsg.theme.id).toBe("t1");
      expect(takeoverMsg.turnNo).toBe(4);
      expect(takeoverMsg.lap).toBe(1);
      expect(takeoverMsg.turnId).not.toBe("mid-turn-id");
      expect(takeoverMsg.snapshot.hostId).toBe("u2");
    }
  });

  it("returnToLobby clears timers and the match", () => {
    const { controller, clock, p2Channel, startArgs, recordMatch } = setupHostTest();

    let turnStart: TurnStartMsg | undefined;
    p2Channel.on("turn_start", (msg) => {
      turnStart = msg;
    });

    controller.startMatch(startArgs);
    expect(turnStart).toBeDefined();

    controller.returnToLobby();

    // Advance clock: no timers fire
    clock.advance(60000);
    expect(recordMatch).not.toHaveBeenCalled();

    // onAnswer after returnToLobby is a no-op
    if (turnStart) {
      controller.onAnswer({
        v: 1,
        from: "u1",
        matchId: turnStart.matchId,
        turnId: turnStart.turnId,
        label: turnStart.theme.classes[0] ?? "apple",
        confidence: 0.9,
      });
    }
    expect(recordMatch).not.toHaveBeenCalled();
  });
});
