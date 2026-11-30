export interface Announcer {
  /** Offers the text now showing, or null when it went away. */
  push(text: string | null): void;
  dispose(): void;
}

export interface AnnouncerOptions {
  intervalMs: number;
  /** Receives the text to read aloud, or "" to empty the live region. */
  announce: (text: string) => void;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

/**
 * Decides what a screen reader hears from a value that changes several times a second: the
 * first text at once, then at most one announcement per interval, only the latest text, and
 * only when it differs from the last one read. A text that goes away resets the cycle.
 */
export function createAnnouncer(options: AnnouncerOptions): Announcer {
  const { intervalMs, announce } = options;
  const now = options.now ?? (() => performance.now());
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer =
    options.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));

  let spoken = "";
  let lastAt: number | null = null;
  let timer: unknown = null;

  const cancel = (): void => {
    if (timer !== null) clearTimer(timer);
    timer = null;
  };

  return {
    push(text) {
      cancel();
      if (text === null) {
        spoken = "";
        lastAt = null;
        announce("");
        return;
      }
      if (text === spoken) return;
      const speak = (): void => {
        timer = null;
        spoken = text;
        lastAt = now();
        announce(text);
      };
      const wait = lastAt === null ? 0 : Math.max(0, lastAt + intervalMs - now());
      if (wait === 0) speak();
      else timer = setTimer(speak, wait);
    },
    dispose: cancel,
  };
}
