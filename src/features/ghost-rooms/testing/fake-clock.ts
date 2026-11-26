import type { Clock } from "../realtime/clock";

export interface FakeClock extends Clock {
  advance(ms: number): void;
}

interface ScheduledTimer {
  id: number;
  time: number;
  cb: () => void;
  cancelled: boolean;
}

export function createFakeClock(initialTime = 0): FakeClock {
  let currentTime = initialTime;
  let nextId = 1;
  const timers: ScheduledTimer[] = [];

  return {
    now(): number {
      return currentTime;
    },
    setTimeout(cb: () => void, ms: number): () => void {
      const timer: ScheduledTimer = {
        id: nextId++,
        time: currentTime + Math.max(0, ms),
        cb,
        cancelled: false,
      };
      timers.push(timer);
      return () => {
        timer.cancelled = true;
      };
    },
    advance(ms: number): void {
      if (ms < 0) return;
      const targetTime = currentTime + ms;

      while (true) {
        let earliestIndex = -1;
        let earliestTime = Number.POSITIVE_INFINITY;
        let earliestId = Number.POSITIVE_INFINITY;

        for (let i = 0; i < timers.length; i++) {
          const t = timers[i];
          if (!t || t.cancelled) continue;
          if (t.time <= targetTime) {
            if (t.time < earliestTime || (t.time === earliestTime && t.id < earliestId)) {
              earliestTime = t.time;
              earliestId = t.id;
              earliestIndex = i;
            }
          }
        }

        if (earliestIndex === -1) {
          break;
        }

        const [timer] = timers.splice(earliestIndex, 1);
        if (timer && !timer.cancelled) {
          currentTime = timer.time;
          timer.cb();
        }
      }

      currentTime = targetTime;
    },
  };
}
