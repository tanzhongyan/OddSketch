// Ghost room pumpkin sounds, made in code with Web Audio. No sound files.
// Every call does nothing while sound is off, and nothing throws when audio is missing.

export type RoomSound = {
  setEnabled(on: boolean): void;
  /** Creates or resumes the audio context while sound is on. Call from a user gesture. */
  unlock(): void;
  /** One fuse tick. */
  tick(): void;
  /** One crack appearing on the pumpkin. */
  crack(): void;
  /** The wind-up fizz before the pop. */
  fizz(): void;
  /** The low boom at the burst. */
  boom(): void;
  /** The high pop at the burst. */
  pop(): void;
  /** One piece of rind or seed landing. */
  patter(): void;
};

type MakeContext = () => AudioContext | null;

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

type Filter = { type: BiquadFilterType; from: number; to: number };

// White noise through one filter. `attack` > 0 fades the sound in first.
function noise(ctx: AudioContext, seconds: number, gain: number, filter: Filter, attack = 0) {
  const t = ctx.currentTime;
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buf.getChannelData(0);
  // Fixed-seed generator (Park-Miller): the noise sounds the same on every play.
  let s = 1;
  for (let i = 0; i < data.length; i++) {
    s = (s * 16807) % 2147483647;
    data[i] = s / 1073741823 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = filter.type;
  f.frequency.setValueAtTime(filter.from, t);
  f.frequency.exponentialRampToValueAtTime(filter.to, t + seconds);
  const amp = ctx.createGain();
  if (attack > 0) {
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + attack);
  } else {
    amp.gain.setValueAtTime(gain, t);
  }
  amp.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  src.connect(f);
  f.connect(amp);
  amp.connect(ctx.destination);
  src.start(t);
  src.stop(t + seconds);
}

/**
 * Sounds for the ghost room pumpkin. Off until the player turns sound on.
 * shortcut: the context is created once and kept; a suspended context is resumed on each sound.
 */
export function createRoomSound(makeContext: MakeContext = defaultContext): RoomSound {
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
      // Audio is optional; a failed sound must not break the turn.
    }
  };

  return {
    setEnabled(v) {
      on = v;
    },
    unlock() {
      if (!on) return;
      const c = get();
      if (c?.state === "suspended") void c.resume().catch(() => {});
    },
    tick() {
      play((c) => tone(c, "square", 1500, 1400, 0.03, 0.08));
    },
    crack() {
      play((c) => {
        noise(c, 0.07, 0.3, { type: "highpass", from: 2500, to: 2500 });
        tone(c, "triangle", 220, 90, 0.07, 0.2);
      });
    },
    fizz() {
      play((c) => noise(c, 0.6, 0.2, { type: "bandpass", from: 2500, to: 7000 }, 0.5));
    },
    boom() {
      play((c) => {
        noise(c, 0.6, 0.5, { type: "lowpass", from: 1200, to: 80 });
        tone(c, "sine", 140, 38, 0.45, 0.5);
      });
    },
    pop() {
      play((c) => tone(c, "sine", 500, 1600, 0.09, 0.3));
    },
    patter() {
      play((c) => tone(c, "triangle", 1100, 600, 0.03, 0.15));
    },
  };
}
