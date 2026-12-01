import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { COUNTDOWN_MS, ROUND_MS } from "../round";
import { createRunEngine, type RunEngine } from "./engine";
import { createFixtureRunPort, fixtureToday } from "./fixture-port";
import { loadPendingRounds, memoryStore } from "./pending-queue";
import type { DailyRunPort } from "./port";

const NOW = new Date("2026-12-10T12:00:00Z");
const DATE = "2026-12-10";

let t = 0;
const advance = async (ms: number) => {
  t += ms;
  await vi.advanceTimersByTimeAsync(ms);
};

function setup(port?: DailyRunPort) {
  const store = memoryStore();
  const real = port ?? createFixtureRunPort({ store, now: () => NOW });
  const submit = vi.spyOn(real, "submit");
  const engine = createRunEngine({
    today: fixtureToday(DATE),
    port: real,
    store,
    getDrawing: () => makeFakeDrawing(1),
    now: () => t,
    clock: () => NOW,
  });
  return { engine, store, submit, port: real };
}

const guessIn = (engine: RunEngine, index = 0) => {
  const label = engine.getSnapshot().theme?.classes[index] ?? "cat";
  engine.setGuess({ label, confidence: 0.8 });
};

async function toDrawing(engine: RunEngine) {
  engine.modelStatus("ready");
  engine.start();
  await advance(COUNTDOWN_MS);
}

beforeEach(() => {
  vi.useFakeTimers();
  t = 0;
});
afterEach(() => vi.useRealTimers());

describe("round clock", () => {
  it("counts 3, 2, 1, then draws for the full round by the monotonic clock", async () => {
    const { engine } = setup();
    engine.modelStatus("ready");
    expect(engine.getSnapshot().phase).toBe("ready");
    engine.start();
    expect(engine.getSnapshot()).toMatchObject({ phase: "countdown", countdownStep: 3 });
    await advance(1000);
    expect(engine.getSnapshot().countdownStep).toBe(2);
    await advance(2000);
    expect(engine.getSnapshot()).toMatchObject({ phase: "drawing", secondsLeft: ROUND_MS / 1000 });
    await advance(ROUND_MS / 2);
    expect(engine.getSnapshot().secondsLeft).toBe(ROUND_MS / 2000);
  });

  it("ends the round after a throttled tab wakes, however few ticks ran", async () => {
    const { engine, submit } = setup();
    await toDrawing(engine);
    t += ROUND_MS * 2;
    engine.tick();
    expect(submit).toHaveBeenCalledOnce();
    expect(submit.mock.calls[0]?.[0]).toMatchObject({ round: 1, label: null, confidence: 0 });
    await advance(0);
    expect(engine.getSnapshot()).toMatchObject({ phase: "dig", lastResult: { metres: 0 } });
  });

  it("waits for the model, then starts the countdown from the readiness time", async () => {
    const { engine } = setup();
    engine.start();
    expect(engine.getSnapshot()).toMatchObject({ phase: "loading", startPressed: true });
    await advance(1500);
    engine.modelStatus("ready");
    expect(engine.getSnapshot()).toMatchObject({ phase: "countdown", countdownStep: 3 });
  });

  it("stops ticking once the round is over", async () => {
    const { engine } = setup();
    await toDrawing(engine);
    guessIn(engine);
    engine.submit();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("submit", () => {
  it("digs the tier of a guess in the theme and sends one request for a double press", async () => {
    const { engine, submit } = setup();
    await toDrawing(engine);
    guessIn(engine);
    expect(engine.getSnapshot().canSubmit).toBe(true);
    engine.submit();
    engine.submit();
    await advance(0);
    expect(submit).toHaveBeenCalledOnce();
    expect(engine.getSnapshot()).toMatchObject({
      phase: "dig",
      lastResult: { round: 1, tier: "crumb", metres: 4 },
    });
  });

  it("refuses a submit before the first guess, then submits a guess at any confidence", async () => {
    const { engine, submit } = setup();
    await toDrawing(engine);
    engine.submit();
    expect(submit).not.toHaveBeenCalled();
    engine.setGuess({ label: "cat", confidence: 0.02 });
    expect(engine.getSnapshot().canSubmit).toBe(true);
    engine.submit();
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0]?.[0]).toMatchObject({ label: "cat", confidence: 0.02 });
  });

  it("fails a label outside the theme for 0 m", async () => {
    const { engine } = setup();
    await toDrawing(engine);
    engine.setGuess({ label: "not_in_theme", confidence: 0.9 });
    engine.submit();
    await advance(0);
    expect(engine.getSnapshot().lastResult).toMatchObject({ tier: null, metres: 0 });
  });

  it("plays seven rounds, then shows the summary", async () => {
    const { engine } = setup();
    for (let round = 1; round <= 7; round++) {
      await toDrawing(engine);
      guessIn(engine);
      engine.submit();
      await advance(0);
      engine.digDone();
      await advance(0);
      expect(engine.getSnapshot()).toMatchObject({
        phase: "others",
        distribution: { status: "success" },
      });
      engine.next();
      if (round < 7)
        expect(engine.getSnapshot()).toMatchObject({ phase: "ready", round: round + 1 });
    }
    await advance(0);
    const snap = engine.getSnapshot();
    expect(snap.phase).toBe("summary");
    expect(snap.summary.status).toBe("success");
    expect(snap.results).toHaveLength(7);
  });

  it("resumes at the next unplayed round after a reload", async () => {
    const store = memoryStore();
    const port = createFixtureRunPort({ store, now: () => NOW });
    for (let round = 1; round <= 3; round++) {
      await port.submit({ date: DATE, round, drawing: [], label: null, confidence: 0 });
    }
    const today = await port.today();
    const engine = createRunEngine({
      today,
      port,
      store,
      getDrawing: () => [],
      now: () => t,
      clock: () => NOW,
    });
    expect(engine.getSnapshot()).toMatchObject({ round: 4, results: expect.any(Array) });
    expect(engine.getSnapshot().results).toHaveLength(3);
  });
});

describe("offline and practice", () => {
  it("keeps the round when the network drops and sends it after reconnect", async () => {
    const real = createFixtureRunPort({ now: () => NOW });
    let down = true;
    const port: DailyRunPort = {
      ...real,
      submit: async (input) => {
        if (down) throw new Error("Failed to fetch");
        return real.submit(input);
      },
    };
    const { engine, store } = setup(port);
    await toDrawing(engine);
    guessIn(engine);
    engine.submit();
    await advance(0);
    expect(engine.getSnapshot().phase).toBe("offline");
    expect(loadPendingRounds(store, NOW)).toHaveLength(1);
    down = false;
    engine.online();
    await advance(0);
    expect(engine.getSnapshot().phase).toBe("dig");
    expect(loadPendingRounds(store, NOW)).toHaveLength(0);
  });

  it("clears a rejected round and says what to do", async () => {
    const port: DailyRunPort = {
      ...createFixtureRunPort({ now: () => NOW }),
      submit: async () => {
        throw Object.assign(new Error("bad"), { data: { code: "BAD_REQUEST" } });
      },
    };
    const { engine, store } = setup(port);
    await toDrawing(engine);
    guessIn(engine);
    engine.submit();
    await advance(0);
    expect(engine.getSnapshot()).toMatchObject({ phase: "rejected" });
    expect(engine.getSnapshot().message).toMatch(/next round/);
    expect(loadPendingRounds(store, NOW)).toHaveLength(0);
  });

  it("makes no submit request in practice", async () => {
    const { engine, submit } = setup();
    engine.modelStatus("ready");
    engine.practise();
    engine.start();
    await advance(COUNTDOWN_MS);
    guessIn(engine);
    engine.submit();
    await advance(0);
    expect(submit).not.toHaveBeenCalled();
    expect(engine.getSnapshot().phase).toBe("practice-done");
  });
});

describe("power-ups", () => {
  it("pauses on open, resumes with the same time on cancel and restarts on apply", async () => {
    const { engine, submit } = setup();
    await toDrawing(engine);
    await advance(12_000);
    engine.powerUpOpen();
    expect(engine.getSnapshot().phase).toBe("paused");
    await advance(ROUND_MS * 2);
    expect(submit).not.toHaveBeenCalled();
    engine.powerUpCancel();
    expect(engine.getSnapshot()).toMatchObject({
      phase: "drawing",
      secondsLeft: ROUND_MS / 1000 - 12,
    });
    engine.powerUpOpen();
    engine.powerUpApplied("peek", ROUND_MS);
    expect(engine.getSnapshot()).toMatchObject({
      phase: "drawing",
      powerUp: "peek",
      secondsLeft: ROUND_MS / 1000,
    });
    engine.powerUpOpen();
    expect(engine.getSnapshot().phase).toBe("drawing");
  });
});
