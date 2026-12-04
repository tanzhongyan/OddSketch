// Dig sounds are made in code with Web Audio. No sound files.
// Every call does nothing while sound is off, and nothing throws when audio is missing.

export type HitVoice = "scoop" | "pick" | "drill" | "hammer" | "truck" | "duck";

export type DigSound = {
  setEnabled(on: boolean): void;
  /** Creates or resumes the audio context. Call from a user gesture, such as the speaker tap. */
  unlock(): void;
  /** One hit: a crunch plus a thump. `pitch` multiplies the thump pitch (R8: x1.06 per hit). */
  hit(voice: HitVoice, pitch?: number): void;
  /** A new layer breaks open. */
  boom(): void;
  /** The tier gem pops: four rising notes, higher for a higher tier. */
  sparkle(tierIndex: number): void;
  bonk(): void;
  /** The build-up before a rare final strike: a low rumble that swells for `seconds`. */
  rumble(seconds: number): void;
  /** The Moonstone reveal, "KA-BOOM, sparkle-sparkle": the loudest sound in the game. */
  kaboom(): void;
};

type MakeContext = () => AudioContext | null;

// [wave, thump start Hz, thump end Hz, seconds, peak gain, crunch filter, crunch filter Hz].
// Each hit voice has its own flavour.
const HIT: Record<
  HitVoice,
  [OscillatorType, number, number, number, number, BiquadFilterType, number]
> = {
  scoop: ["sine", 180, 90, 0.18, 0.3, "bandpass", 1200],
  pick: ["triangle", 420, 200, 0.16, 0.25, "highpass", 3000],
  drill: ["sawtooth", 200, 180, 0.15, 0.1, "bandpass", 2000],
  hammer: ["square", 240, 120, 0.12, 0.15, "lowpass", 800],
  truck: ["sine", 110, 60, 0.25, 0.3, "lowpass", 400],
  duck: ["triangle", 1400, 2000, 0.12, 0.2, "bandpass", 1500],
};

const SPARKLE_BASE_HZ = 1568;
const SPARKLE_NOTES = [1, 1.26, 1.5, 2];
const SPARKLE_STEP_S = 0.08;

const RUMBLE_HZ: [number, number] = [55, 95];
const KABOOM_S = 1.1;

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
  delay = 0,
) {
  const t = ctx.currentTime + delay;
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

/** A short burst of white noise through one filter, fading out. */
function crunch(
  ctx: AudioContext,
  seconds: number,
  gain: number,
  filter: BiquadFilterType,
  hz: number,
) {
  const t = ctx.currentTime;
  const buffer = ctx.createBuffer(
    1,
    Math.max(1, Math.floor(ctx.sampleRate * seconds)),
    ctx.sampleRate,
  );
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const biquad = ctx.createBiquadFilter();
  biquad.type = filter;
  biquad.frequency.setValueAtTime(hz, t);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  src.connect(biquad);
  biquad.connect(amp);
  amp.connect(ctx.destination);
  src.start(t);
  src.stop(t + seconds);
}

/** A tone whose pitch and volume both swell up to the end, then stop. */
function swell(ctx: AudioContext, from: number, to: number, seconds: number, gain: number) {
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
  amp.gain.setValueAtTime(0.01, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + seconds);
  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + seconds);
}

function sparkleNotes(ctx: AudioContext, base: number, gain: number, delay: number) {
  SPARKLE_NOTES.forEach((note, i) => {
    const hz = base * note;
    tone(ctx, "triangle", hz, hz, 0.2, gain, delay + i * SPARKLE_STEP_S);
  });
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
    hit(voice, pitch = 1) {
      play((c) => {
        const [wave, from, to, seconds, gain, filter, hz] = HIT[voice];
        crunch(c, 0.08, gain, filter, hz);
        tone(c, wave, from * pitch, to * pitch, seconds, gain);
      });
    },
    boom() {
      play((c) => {
        tone(c, "sine", 90, 35, 0.7, 0.5);
        crunch(c, 0.6, 0.4, "lowpass", 300);
      });
    },
    sparkle(tierIndex) {
      // Tiers 0 to 5 start from 1568 Hz up to one octave higher.
      const step = Math.min(5, Math.max(0, Math.floor(tierIndex) || 0));
      const base = SPARKLE_BASE_HZ * 2 ** (step / 5);
      play((c) => sparkleNotes(c, base, 0.15, 0));
    },
    bonk() {
      play((c) => tone(c, "sine", 160, 80, 0.25, 0.3));
    },
    rumble(seconds) {
      const s = Math.max(0.05, Number.isFinite(seconds) ? seconds : 0);
      play((c) => {
        swell(c, RUMBLE_HZ[0], RUMBLE_HZ[1], s, 0.18);
        crunch(c, s, 0.12, "lowpass", 220);
      });
    },
    kaboom() {
      play((c) => {
        tone(c, "sine", 120, 30, KABOOM_S, 0.7);
        crunch(c, KABOOM_S * 0.8, 0.55, "lowpass", 500);
        // "sparkle-sparkle": the top tier's notes twice, the second an octave up.
        sparkleNotes(c, SPARKLE_BASE_HZ * 2, 0.2, 0.25);
        sparkleNotes(c, SPARKLE_BASE_HZ * 4, 0.15, 0.6);
      });
    },
  };
}

/** The app's shared dig sound, turned on and off by the speaker button. */
export const digSound = createDigSound();
