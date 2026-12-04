import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { COUNTDOWN_MS, ROUND_MS } from "../round";
import { createRunEngine, type RunEngine } from "./engine";
import { createFixtureRunPort, fixtureToday } from "./fixture-port";
import { sampleDistribution } from "./fixtures";
import type { RunDistribution, RunSubmitInput } from "./model";
import { loadPendingRounds, memoryStore, savePendingRound } from "./pending-queue";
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

function makeEngine(port: DailyRunPort, store = memoryStore()): RunEngine {
  return createRunEngine({
    today: fixtureToday(DATE),
    port,
    store,
    getDrawing: () => makeFakeDrawing(1),
    now: () => t,
    clock: () => NOW,
  });
}

/** Plays one round from the ready screen: countdown, guess, submit, dig, next. */
async function playRound(engine: RunEngine) {
  engine.start();
  await advance(COUNTDOWN_MS);
  guessIn(engine);
  engine.submit();
  await advance(0);
  engine.digDone();
  await advance(0);
  engine.next();
}

const withError = (error: unknown) => Object.assign(new Error("server"), { data: error });
const deferred = <T>() => {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};

describe("model and retry", () => {
  it("shows a model error, and a retry loads the model again", () => {
    const { engine } = setup();
    engine.modelStatus("error");
    expect(engine.getSnapshot().phase).toBe("model-error");
    engine.retryModel();
    expect(engine.getSnapshot().phase).toBe("loading");
    engine.modelStatus("ready");
    expect(engine.getSnapshot().phase).toBe("ready");
  });

  it("drops a pressed Start when the model fails, and starts again after retry", () => {
    const { engine } = setup();
    engine.start();
    engine.modelStatus("error");
    expect(engine.getSnapshot().phase).toBe("model-error");
    engine.retryModel();
    engine.modelStatus("ready");
    expect(engine.getSnapshot()).toMatchObject({ phase: "ready", startPressed: false });
  });

  it("waits out a rate limit, then sends the round once", async () => {
    const real = createFixtureRunPort({ now: () => NOW });
    let calls = 0;
    const port: DailyRunPort = {
      ...real,
      submit: async (input) => {
        calls++;
        if (calls === 1) throw withError({ code: "TOO_MANY_REQUESTS", retryAfterSeconds: 2 });
        return real.submit(input);
      },
    };
    const engine = makeEngine(port);
    engine.modelStatus("ready");
    engine.start();
    await advance(COUNTDOWN_MS);
    guessIn(engine);
    engine.submit();
    await advance(0);
    expect(calls).toBe(1);
    await advance(1999);
    expect(calls).toBe(1);
    await advance(1);
    expect(calls).toBe(2);
    await advance(0);
    expect(engine.getSnapshot()).toMatchObject({ phase: "dig", round: 1 });
  });

  it("signs in once, then resends the round", async () => {
    const real = createFixtureRunPort({ now: () => NOW });
    let calls = 0;
    const port: DailyRunPort = {
      ...real,
      submit: async (input) => {
        calls++;
        if (calls === 1) throw withError({ code: "UNAUTHORIZED" });
        return real.submit(input);
      },
    };
    const ensureSession = vi.fn(async () => ({ ok: true }));
    const engine = createRunEngine({
      today: fixtureToday(DATE),
      port,
      store: memoryStore(),
      getDrawing: () => makeFakeDrawing(1),
      now: () => t,
      clock: () => NOW,
      ensureSession,
    });
    engine.modelStatus("ready");
    engine.start();
    await advance(COUNTDOWN_MS);
    guessIn(engine);
    engine.submit();
    await advance(0);
    await advance(0);
    expect(ensureSession).toHaveBeenCalledOnce();
    expect(calls).toBe(2);
    expect(engine.getSnapshot().phase).toBe("dig");
  });

  it("gives up after a second sign-in failure and clears the round", async () => {
    const real = createFixtureRunPort({ now: () => NOW });
    let calls = 0;
    const port: DailyRunPort = {
      ...real,
      submit: async () => {
        calls++;
        throw withError({ code: "UNAUTHORIZED" });
      },
    };
    const store = memoryStore();
    const engine = makeEngine(port, store);
    engine.modelStatus("ready");
    engine.start();
    await advance(COUNTDOWN_MS);
    guessIn(engine);
    engine.submit();
    await advance(0);
    await advance(0);
    expect(calls).toBe(2);
    expect(engine.getSnapshot()).toMatchObject({ phase: "rejected" });
    expect(engine.getSnapshot().message).toMatch(/next round/);
    expect(loadPendingRounds(store, NOW)).toHaveLength(0);
  });

  it("ignores a late distribution answer once one has loaded", async () => {
    const first = deferred<RunDistribution>();
    const second = deferred<RunDistribution>();
    const waiting = [first, second];
    const real = createFixtureRunPort({ now: () => NOW });
    const port: DailyRunPort = {
      ...real,
      distribution: () => (waiting.shift() ?? first).promise,
    };
    const engine = makeEngine(port);
    engine.modelStatus("ready");
    engine.start();
    await advance(COUNTDOWN_MS);
    guessIn(engine);
    engine.submit();
    await advance(0);
    engine.digDone();
    engine.retryDistribution();
    second.resolve(sampleDistribution({ total: 2 }));
    await advance(0);
    first.resolve(sampleDistribution({ total: 1 }));
    await advance(0);
    expect(engine.getSnapshot().distribution).toMatchObject({
      status: "success",
      data: { total: 2 },
    });
  });

  it("shows a failed distribution, and a retry loads it", async () => {
    const real = createFixtureRunPort({ now: () => NOW });
    let calls = 0;
    const port: DailyRunPort = {
      ...real,
      distribution: (input) => {
        calls++;
        return calls === 1 ? Promise.reject(new Error("down")) : real.distribution(input);
      },
    };
    const engine = makeEngine(port);
    engine.modelStatus("ready");
    engine.start();
    await advance(COUNTDOWN_MS);
    guessIn(engine);
    engine.submit();
    await advance(0);
    engine.digDone();
    await advance(0);
    expect(engine.getSnapshot().distribution.status).toBe("error");
    engine.retryDistribution();
    await advance(0);
    expect(engine.getSnapshot().distribution).toMatchObject({
      status: "success",
      data: { round: 1 },
    });
  });

  it("shows a failed summary after the seventh round", async () => {
    const real = createFixtureRunPort({ now: () => NOW });
    const port: DailyRunPort = {
      ...real,
      summary: () => Promise.reject(new Error("down")),
    };
    const engine = makeEngine(port);
    engine.modelStatus("ready");
    for (let round = 1; round <= 7; round++) await playRound(engine);
    await advance(0);
    expect(engine.getSnapshot()).toMatchObject({
      phase: "summary",
      summary: { status: "error" },
    });
  });

  it("does nothing on Next before the round is over", () => {
    const { engine } = setup();
    engine.modelStatus("ready");
    engine.next();
    expect(engine.getSnapshot().phase).toBe("ready");
  });
});

describe("practice counting and exit", () => {
  it("runs past seven practice rounds and wraps the theme list", async () => {
    const { engine, submit } = setup();
    engine.modelStatus("ready");
    engine.practise();
    const seen: (string | undefined)[] = [];
    for (let i = 0; i < 8; i++) {
      seen.push(engine.getSnapshot().theme?.themeId);
      await playRound(engine);
    }
    const ids = fixtureToday(DATE).themes.map((theme) => theme.themeId);
    expect(seen.slice(0, 7)).toEqual(ids);
    expect(seen[7]).toBe(ids[0]);
    expect(engine.getSnapshot()).toMatchObject({ practice: true, round: 9 });
    expect(submit).not.toHaveBeenCalled();
  });

  it("ends practice and returns to the ranked run, which is still unplayed", async () => {
    const { engine } = setup();
    engine.modelStatus("ready");
    engine.practise();
    engine.start();
    await advance(COUNTDOWN_MS);
    guessIn(engine);
    engine.submit();
    await advance(0);
    expect(engine.getSnapshot().phase).toBe("practice-done");
    engine.exitPractice();
    expect(engine.getSnapshot()).toMatchObject({ practice: false, round: 1, phase: "ready" });
    expect(engine.getSnapshot().results).toEqual([]);
  });

  it("leaves a ranked run alone when Exit practice is pressed", () => {
    const { engine } = setup();
    engine.modelStatus("ready");
    engine.exitPractice();
    expect(engine.getSnapshot()).toMatchObject({ practice: false, phase: "ready" });
  });
});

describe("refresh, recovery and subscribers", () => {
  it("resumes at the round after the server has more results than the screen", async () => {
    const store = memoryStore();
    const real = createFixtureRunPort({ store, now: () => NOW });
    for (const round of [1, 2]) {
      await real.submit({ date: DATE, round, drawing: [], label: null, confidence: 0 });
    }
    const engine = makeEngine(real, store);
    await engine.refetchToday();
    expect(engine.getSnapshot()).toMatchObject({ round: 3 });
    expect(engine.getSnapshot().results).toHaveLength(2);
  });

  it("keeps the screen when the refresh fails", async () => {
    const real = createFixtureRunPort({ now: () => NOW });
    const port: DailyRunPort = { ...real, today: () => Promise.reject(new Error("down")) };
    const engine = makeEngine(port);
    await engine.refetchToday();
    expect(engine.getSnapshot()).toMatchObject({ round: 1, phase: "loading" });
  });

  it("sends rounds saved by an earlier load and resumes after them", async () => {
    const store = memoryStore();
    const real = createFixtureRunPort({ store, now: () => NOW });
    const entry = (round: number): RunSubmitInput => ({
      date: DATE,
      round,
      drawing: [],
      label: null,
      confidence: 0,
    });
    savePendingRound(store, entry(1));
    savePendingRound(store, entry(2));
    const engine = makeEngine(real, store);
    await engine.recover();
    expect(engine.getSnapshot()).toMatchObject({ round: 3 });
    expect(engine.getSnapshot().results).toHaveLength(2);
    expect(loadPendingRounds(store, NOW)).toHaveLength(0);
  });

  it("drops saved rounds the server refuses", async () => {
    const store = memoryStore();
    const real = createFixtureRunPort({ now: () => NOW });
    const port: DailyRunPort = {
      ...real,
      submit: () => Promise.reject(withError({ code: "BAD_REQUEST" })),
    };
    savePendingRound(store, { date: DATE, round: 1, drawing: [], label: null, confidence: 0 });
    const engine = makeEngine(port, store);
    await engine.recover();
    expect(loadPendingRounds(store, NOW)).toHaveLength(0);
    expect(engine.getSnapshot()).toMatchObject({ round: 1, results: [] });
  });

  it("keeps saved rounds for a later try while offline", async () => {
    const store = memoryStore();
    const real = createFixtureRunPort({ now: () => NOW });
    const port: DailyRunPort = {
      ...real,
      submit: () => Promise.reject(new Error("Failed to fetch")),
    };
    savePendingRound(store, { date: DATE, round: 1, drawing: [], label: null, confidence: 0 });
    savePendingRound(store, { date: DATE, round: 2, drawing: [], label: null, confidence: 0 });
    const engine = makeEngine(port, store);
    await engine.recover();
    expect(loadPendingRounds(store, NOW)).toHaveLength(2);
  });

  it("tells each subscriber about changes until it unsubscribes", () => {
    const { engine } = setup();
    const listener = vi.fn();
    const off = engine.subscribe(listener);
    engine.setGuess({ label: "cat", confidence: 0.5 });
    expect(listener).toHaveBeenCalledOnce();
    off();
    engine.setGuess(null);
    expect(listener).toHaveBeenCalledOnce();
  });

  it("stops the round clock on dispose", async () => {
    const { engine } = setup();
    await toDrawing(engine);
    expect(vi.getTimerCount()).toBe(1);
    engine.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("ignores Online unless the round is offline", async () => {
    const { engine, submit } = setup();
    engine.online();
    expect(submit).not.toHaveBeenCalled();
    expect(engine.getSnapshot().phase).toBe("loading");
  });
});
