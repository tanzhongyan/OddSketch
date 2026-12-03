import { describe, expect, it, vi } from "vitest";
import { createRoomSound } from "./room-sound";

type Source = { start: number; stop: number };

// Records every source so the tests can count nodes and check how long each sound lasts.
function fakeContext() {
  const sources: Source[] = [];
  const made = { nodes: 0 };
  const param = () => ({ setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const timed = () => {
    let rec: Source | undefined;
    return {
      start(t: number) {
        rec = { start: t, stop: Number.NaN };
        sources.push(rec);
      },
      stop(t: number) {
        if (rec) rec.stop = t;
      },
    };
  };
  const ctx = {
    currentTime: 1,
    sampleRate: 8000,
    state: "running",
    destination: {},
    resume: () => Promise.resolve(),
    sources,
    made,
    createGain() {
      made.nodes++;
      return { gain: param(), connect() {} };
    },
    createBiquadFilter() {
      made.nodes++;
      return { type: "", frequency: param(), connect() {} };
    },
    createBuffer(_channels: number, length: number) {
      made.nodes++;
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    },
    createBufferSource() {
      made.nodes++;
      return { buffer: null, connect() {}, ...timed() };
    },
    createOscillator() {
      made.nodes++;
      return { type: "sine", frequency: param(), connect() {}, ...timed() };
    },
  };
  return ctx as unknown as AudioContext & typeof ctx;
}

const SOUNDS = ["tick", "crack", "fizz", "boom", "pop", "patter"] as const;

describe("createRoomSound", () => {
  it("makes no nodes and never asks for a context while sound is off", () => {
    const ctx = fakeContext();
    const makeContext = vi.fn(() => ctx);
    const sound = createRoomSound(makeContext);
    for (const name of SOUNDS) sound[name]();
    expect(makeContext).not.toHaveBeenCalled();
    expect(ctx.made.nodes).toBe(0);
  });

  it("makes a short sound for every moment once sound is on", () => {
    for (const name of SOUNDS) {
      const ctx = fakeContext();
      const sound = createRoomSound(() => ctx);
      sound.setEnabled(true);
      sound[name]();
      expect(ctx.made.nodes, name).toBeGreaterThan(0);
      expect(ctx.sources.length, name).toBeGreaterThan(0);
      for (const s of ctx.sources) {
        expect(s.stop - s.start, name).toBeGreaterThan(0);
        expect(s.stop - s.start, name).toBeLessThanOrEqual(0.7);
      }
    }
  });

  it("does nothing and never throws when there is no AudioContext", () => {
    const sound = createRoomSound(() => null);
    sound.setEnabled(true);
    expect(() => {
      sound.unlock();
      for (const name of SOUNDS) sound[name]();
    }).not.toThrow();
  });

  it("resumes a suspended context on a tap once sound is on", () => {
    const ctx = fakeContext();
    ctx.state = "suspended";
    const resume = vi.fn(() => Promise.resolve());
    ctx.resume = resume;
    const sound = createRoomSound(() => ctx);
    sound.setEnabled(true);
    sound.unlock();
    expect(resume).toHaveBeenCalledTimes(1);
  });

  it("creates no context on a tap while sound is off", () => {
    const makeContext = vi.fn(() => fakeContext());
    const sound = createRoomSound(makeContext);
    sound.unlock();
    expect(makeContext).not.toHaveBeenCalled();
  });

  it("never throws when creating the AudioContext fails", () => {
    const sound = createRoomSound(() => {
      throw new Error("autoplay blocked");
    });
    sound.setEnabled(true);
    expect(() => sound.boom()).not.toThrow();
  });
});
