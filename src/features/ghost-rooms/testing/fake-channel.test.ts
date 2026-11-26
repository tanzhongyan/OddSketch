import { describe, expect, it } from "vitest";
import { realClock } from "../realtime/clock";
import { createFakeChannelPair, createFakeRoom } from "./fake-channel";
import { createFakeClock } from "./fake-clock";

describe("fake room", () => {
  it("a broadcast reaches the others and not the sender", () => {
    const room = createFakeRoom(3);
    const [ch0, ch1, ch2] = room;

    const ch0Received: unknown[] = [];
    const ch1Received: unknown[] = [];
    const ch2Received: unknown[] = [];

    ch0?.onBroadcast("chat", (p) => ch0Received.push(p));
    ch1?.onBroadcast("chat", (p) => ch1Received.push(p));
    ch2?.onBroadcast("chat", (p) => ch2Received.push(p));

    ch0?.send("chat", { text: "from ch0" });

    expect(ch0Received).toHaveLength(0); // not sender
    expect(ch1Received).toEqual([{ text: "from ch0" }]);
    expect(ch2Received).toEqual([{ text: "from ch0" }]);
  });

  it("drop fires presence callbacks with the dropped id missing", () => {
    const room = createFakeRoom(3);
    const [ch0, ch1, ch2] = room;

    let ch0Presence: Record<string, unknown[]> = {};
    ch0?.onPresence((state) => {
      ch0Presence = state;
    });

    ch0?.track({ name: "player-0" });
    ch1?.track({ name: "player-1" });
    ch2?.track({ name: "player-2" });

    expect(Object.keys(ch0Presence).sort()).toEqual(["user-0", "user-1", "user-2"]);

    // Drop channel 1
    room.drop(1);

    expect(Object.keys(ch0Presence).sort()).toEqual(["user-0", "user-2"]);
    expect(ch0Presence["user-1"]).toBeUndefined();
  });

  it("rejoin restores presence", () => {
    const room = createFakeRoom(3);
    const [ch0, ch1, ch2] = room;

    let ch0Presence: Record<string, unknown[]> = {};
    ch0?.onPresence((state) => {
      ch0Presence = state;
    });

    ch0?.track({ name: "player-0" });
    ch1?.track({ name: "player-1" });
    ch2?.track({ name: "player-2" });

    room.drop(1);
    expect(Object.keys(ch0Presence).sort()).toEqual(["user-0", "user-2"]);

    room.rejoin(1);
    expect(Object.keys(ch0Presence).sort()).toEqual(["user-0", "user-1", "user-2"]);
    expect(ch0Presence["user-1"]).toEqual([{ name: "player-1" }]);
  });

  it("createFakeChannelPair creates 2 channels", () => {
    const pair = createFakeChannelPair();
    expect(pair).toHaveLength(2);

    const received: unknown[] = [];
    pair[1]?.onBroadcast("ping", (p) => received.push(p));
    pair[0]?.send("ping", { data: 42 });

    expect(received).toEqual([{ data: 42 }]);
  });
});

describe("fake clock", () => {
  it("fires timers in order and not before their time", () => {
    const clock = createFakeClock(100);
    expect(clock.now()).toBe(100);

    const events: string[] = [];

    clock.setTimeout(() => {
      events.push(`timer-300 at ${clock.now()}`);
    }, 300);

    clock.setTimeout(() => {
      events.push(`timer-100 at ${clock.now()}`);
    }, 100);

    clock.setTimeout(() => {
      events.push(`timer-200 at ${clock.now()}`);
    }, 200);

    // Advance 50ms - none fire
    clock.advance(50);
    expect(clock.now()).toBe(150);
    expect(events).toEqual([]);

    // Advance another 100ms (total 150ms from start, now = 250)
    // timer-100 (scheduled at 200) and timer-200 (scheduled at 300) -> timer-100 should fire at 200
    clock.advance(100);
    expect(clock.now()).toBe(250);
    expect(events).toEqual(["timer-100 at 200"]);

    // Advance another 200ms (now = 450)
    // timer-200 (scheduled at 300) and timer-300 (scheduled at 400) fire in order
    clock.advance(200);
    expect(clock.now()).toBe(450);
    expect(events).toEqual(["timer-100 at 200", "timer-200 at 300", "timer-300 at 400"]);
  });

  it("a cancelled timer never fires", () => {
    const clock = createFakeClock(0);
    let fired = false;

    const cancel = clock.setTimeout(() => {
      fired = true;
    }, 50);

    cancel();
    clock.advance(100);

    expect(fired).toBe(false);
  });

  it("realClock provides now and setTimeout", async () => {
    const t0 = realClock.now();
    expect(typeof t0).toBe("number");
    let fired = false;
    const cancel = realClock.setTimeout(() => {
      fired = true;
    }, 10);
    expect(typeof cancel).toBe("function");
    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(fired).toBe(true);
  });
});
