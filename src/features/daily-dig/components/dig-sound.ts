// Dig sounds are made in code with Web Audio. No sound files.
// Every call does nothing while sound is off, and nothing throws when audio is missing.

export type HitVoice = "scoop" | "pick" | "drill" | "hammer" | "truck" | "duck";

export type DigSound = {
  setEnabled(on: boolean): void;
  /** Creates or resumes the audio context. Call from a user gesture, such as the speaker tap. */
  unlock(): void;
  hit(voice: HitVoice): void;
  clink(): void;
  ding(tierIndex: number): void;
  bonk(): void;
};

type MakeContext = () => AudioContext | null;

// [wave, start Hz, end Hz, seconds, peak gain]. Each hit voice shifts the thud a little.
const HIT: Record<HitVoice, [OscillatorType, number, number, number, number]> = {
  scoop: ["sine", 180, 90, 0.18, 0.3],
  pick: ["triangle", 420, 200, 0.16, 0.25],
  drill: ["sawtooth", 200, 180, 0.15, 0.1],
  hammer: ["square", 240, 120, 0.12, 0.15],
  truck: ["sine", 110, 60, 0.25, 0.3],
  duck: ["triangle", 1400, 2000, 0.12, 0.2],
};

function defaultContext(): AudioContext | null {
  return typeof AudioContext === "undefined" ? null : new AudioContext();
}

function tone(
  ctx: AudioContext,
  wave: OscillatorType,
  from: number,
  to: number,
  seconds: number,
  gain: number,
) {
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + seconds);
}

/**
 * Sound for the Daily Dig. Off by default; the caller turns it on.
 * shortcut: the context is created once and kept; a browser that suspends it is resumed on each sound.
 */
export function createDigSound(makeContext: MakeContext = defaultContext): DigSound {
  let on = false;
  // undefined means the context has not been tried yet.
  let ctx: AudioContext | null | undefined;

  const get = (): AudioContext | null => {
    if (ctx === undefined) {
      try {
        ctx = makeContext();
      } catch {
        ctx = null;
      }
    }
    return ctx ?? null;
  };

  const play = (fn: (c: AudioContext) => void) => {
    if (!on) return;
    const c = get();
    if (!c) return;
    try {
      if (c.state === "suspended") void c.resume().catch(() => {});
      fn(c);
    } catch {
      // Audio is optional; a failed sound must not break the dig.
    }
  };

  return {
    setEnabled(v) {
      on = v;
    },
    unlock() {
      const c = get();
      if (c?.state === "suspended") void c.resume().catch(() => {});
    },
    hit(voice) {
      play((c) => {
        const [wave, from, to, seconds, gain] = HIT[voice];
        tone(c, wave, from, to, seconds, gain);
      });
    },
    clink() {
      play((c) => tone(c, "triangle", 2400, 1800, 0.12, 0.15));
    },
    ding(tierIndex) {
      // Tiers 0 to 5 ring from 660 Hz up to 1320 Hz.
      const step = Math.min(5, Math.max(0, Math.floor(tierIndex) || 0));
      const hz = 660 * 2 ** (step / 5);
      play((c) => tone(c, "sine", hz, hz, 0.35, 0.2));
    },
    bonk() {
      play((c) => tone(c, "sine", 160, 80, 0.25, 0.3));
    },
  };
}

/** The app's shared dig sound, turned on and off by the speaker button. */
export const digSound = createDigSound();
