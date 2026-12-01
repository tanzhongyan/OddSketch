import { describe, expect, it } from "vitest";
import type { ChannelStatus } from "../channel";
import { scriptedMatch } from "../fixtures/scripted-match";
import type { ServerMessage } from "../room-messages";
import { createFakeChannel, type ScriptClock } from "./fake-channel";

function manualClock() {
  let now = 0;
  const timers: { at: number; id: number; run: () => void; live: boolean }[] = [];
  let nextId = 0;
  const clock: ScriptClock & { advance(ms: number): void } = {
    setTimeout(run, ms) {
      const timer = { at: now + ms, id: nextId++, run, live: true };
      timers.push(timer);
      return () => {
        timer.live = false;
      };
    },
    advance(ms) {
      const until = now + ms;
      for (;;) {
        const due = timers
          .filter((timer) => timer.live && timer.at <= until)
          .sort((a, b) => a.at - b.at || a.id - b.id)[0];
        if (!due) break;
        due.live = false;
        now = due.at;
        due.run();
      }
      now = until;
    },
  };
  return clock;
}

describe("createFakeChannel", () => {
  it("opens, then replays the script on the clock", () => {
    const clock = manualClock();
    const channel = createFakeChannel(scriptedMatch, clock);
    const received: ServerMessage[] = [];
    const statuses: ChannelStatus[] = [];
    channel.onMessage((message) => received.push(message));
    channel.onStatus((status) => statuses.push(status));

    expect(channel.status).toBe("connecting");
    clock.advance(0);
    expect(statuses).toEqual(["open"]);
    expect(received.map((m) => m.type)).toEqual(["hello", "snapshot"]);

    clock.advance(30_000);
    expect(received).toEqual(scriptedMatch.map((step) => step.message));
  });

  it("records what the code under test sends while open", () => {
    const clock = manualClock();
    const channel = createFakeChannel([], clock);
    channel.send({ type: "ready", ready: true });
    clock.advance(0);
    channel.send({ type: "chat", text: "hi" });
    expect(channel.sent).toEqual([{ type: "chat", text: "hi" }]);
  });

  it("stops delivering after close or an unsubscribe", () => {
    const clock = manualClock();
    const channel = createFakeChannel(scriptedMatch, clock);
    const received: ServerMessage[] = [];
    const stop = channel.onMessage((message) => received.push(message));
    clock.advance(0);
    stop();
    clock.advance(1000);
    expect(received).toHaveLength(2);
    channel.close();
    expect(channel.status).toBe("closed");
  });

  it("goes outdated when hello names another protocol version", () => {
    const clock = manualClock();
    const hello: ServerMessage = {
      type: "hello",
      protocolVersion: 99,
      playerId: "11111111-1111-4111-8111-111111111111",
      hostId: "11111111-1111-4111-8111-111111111111",
    };
    const channel = createFakeChannel([{ atMs: 10, message: hello }], clock);
    const received: ServerMessage[] = [];
    channel.onMessage((message) => received.push(message));
    clock.advance(10);
    expect(channel.status).toBe("outdated");
    expect(received).toEqual([]);
  });
});
