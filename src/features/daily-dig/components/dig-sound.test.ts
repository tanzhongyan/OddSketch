import { describe, expect, it, vi } from "vitest";
import { createDigSound, type DigSound, type HitVoice } from "./dig-sound";

type Source = { start: number; stop: number };

// A recording stand-in for AudioContext: it logs every source and every oscillator frequency.
function fakeContext() {
  const sources: Source[] = [];
  const freqs: number[] = [];
  const created = { nodes: 0 };
  const param = () => ({
    setValueAtTime() {},
    exponentialRampToValueAtTime() {},
  });
  const ctx = {
    currentTime: 1,
    sampleRate: 8000,
    state: "running",
    destination: {},
    sources,
    freqs,
    created,
    resume: () => Promise.resolve(),
    createGain() {
      created.nodes++;
      return { gain: param(), connect() {} };
    },
    createBiquadFilter() {
      created.nodes++;
      return { type: "", frequency: param(), connect() {} };
    },
    createBuffer(_channels: number, length: number) {
      created.nodes++;
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    },
    createBufferSource() {
      created.nodes++;
      let rec: Source | undefined;
      return {
        buffer: null,
        connect() {},
        start(t: number) {
          rec = { start: t, stop: Number.NaN };
          sources.push(rec);
        },
        stop(t: number) {
          if (rec) rec.stop = t;
        },
      };
    },
    createOscillator() {
      created.nodes++;
      let rec: Source | undefined;
      return {
        type: "sine",
        frequency: {
          setValueAtTime(v: number) {
            freqs.push(v);
          },
          exponentialRampToValueAtTime() {},
        },
        connect() {},
        start(t: number) {
          rec = { start: t, stop: Number.NaN };
          sources.push(rec);
        },
        stop(t: number) {
          if (rec) rec.stop = t;
        },
      };
    },
  };
  return ctx as unknown as AudioContext & typeof ctx;
}

const VOICES: HitVoice[] = ["scoop", "pick", "drill", "hammer", "truck", "duck"];

describe("createDigSound", () => {
  it("makes no audio nodes and never asks for a context while sound is off", () => {
    const ctx = fakeContext();
    const makeContext = vi.fn(() => ctx);
    const sound: DigSound = createDigSound(makeContext);
    for (const v of VOICES) sound.hit(v);
    sound.boom();
    sound.sparkle(3);
    sound.bonk();
    expect(makeContext).not.toHaveBeenCalled();
    expect(ctx.created.nodes).toBe(0);
  });

  it("starts a short source for a hit once sound is on", () => {
    const ctx = fakeContext();
    const sound = createDigSound(() => ctx);
    sound.setEnabled(true);
    sound.hit("scoop");
    expect(ctx.sources.length).toBeGreaterThan(0);
    for (const s of ctx.sources) {
      expect(s.stop - s.start).toBeGreaterThan(0);
      expect(s.stop - s.start).toBeLessThanOrEqual(0.4);
    }
  });

  it("plays a boom and a four-note sparkle once sound is on", () => {
    const ctx = fakeContext();
    const sound = createDigSound(() => ctx);
    sound.setEnabled(true);
    sound.boom();
    const afterBoom = ctx.sources.length;
    expect(afterBoom).toBeGreaterThan(0);
    sound.sparkle(2);
    expect(ctx.sources.length - afterBoom).toBeGreaterThanOrEqual(4);
  });

  it("starts a higher sparkle for a higher tier", () => {
    const low = fakeContext();
    const high = fakeContext();
    const soundLow = createDigSound(() => low);
    const soundHigh = createDigSound(() => high);
    soundLow.setEnabled(true);
    soundHigh.setEnabled(true);
    soundLow.sparkle(0);
    soundHigh.sparkle(5);
    expect(high.freqs[0]).toBeGreaterThan(low.freqs[0] ?? Number.NaN);
    expect(low.freqs[0]).toBeCloseTo(1568, -1);
  });

  it("takes a pitch factor on a hit and never throws", () => {
    const ctx = fakeContext();
    const sound = createDigSound(() => ctx);
    sound.setEnabled(true);
    expect(() => sound.hit("pick", 1.5)).not.toThrow();
    expect(ctx.sources.length).toBeGreaterThan(0);
  });

  it("makes no nodes for boom or sparkle while sound is off", () => {
    const ctx = fakeContext();
    const sound = createDigSound(() => ctx);
    sound.boom();
    sound.sparkle(3);
    sound.hit("duck", 1.2);
    expect(ctx.created.nodes).toBe(0);
  });

  it("does nothing and never throws when there is no AudioContext", () => {
    const sound = createDigSound(() => null);
    sound.setEnabled(true);
    expect(() => {
      sound.unlock();
      for (const v of VOICES) sound.hit(v);
      sound.boom();
      sound.sparkle(-1);
      sound.sparkle(Number.NaN);
      sound.bonk();
    }).not.toThrow();
  });

  it("never throws when creating the AudioContext fails", () => {
    const sound = createDigSound(() => {
      throw new Error("autoplay blocked");
    });
    sound.setEnabled(true);
    expect(() => {
      sound.unlock();
      sound.hit("duck");
    }).not.toThrow();
  });
});
