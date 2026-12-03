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
    sound.clink();
    sound.ding(3);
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

  it("rings a higher ding for a higher tier", () => {
    const low = fakeContext();
    const high = fakeContext();
    const soundLow = createDigSound(() => low);
    const soundHigh = createDigSound(() => high);
    soundLow.setEnabled(true);
    soundHigh.setEnabled(true);
    soundLow.ding(0);
    soundHigh.ding(5);
    expect(high.freqs[0]).toBeGreaterThan(low.freqs[0] ?? Number.NaN);
  });

  it("does nothing and never throws when there is no AudioContext", () => {
    const sound = createDigSound(() => null);
    sound.setEnabled(true);
    expect(() => {
      sound.unlock();
      for (const v of VOICES) sound.hit(v);
      sound.clink();
      sound.ding(-1);
      sound.ding(Number.NaN);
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
