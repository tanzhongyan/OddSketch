export interface Clock {
  now(): number;
  setTimeout(cb: () => void, ms: number): () => void;
}

export const realClock: Clock = {
  now: () => performance.now(),
  setTimeout: (cb: () => void, ms: number): (() => void) => {
    const id = setTimeout(cb, ms);
    return () => clearTimeout(id);
  },
};
