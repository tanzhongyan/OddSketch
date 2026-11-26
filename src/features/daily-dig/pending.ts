import { isSubmittableDate } from "./schedule";
import { type SubmitInput, submitInputSchema } from "./schemas/daily";

export const PENDING_KEY = "oddsketch.daily.pending";

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function savePending(store: KeyValueStore, entry: SubmitInput): boolean {
  try {
    store.setItem(PENDING_KEY, JSON.stringify(entry));
    return true;
  } catch {
    return false;
  }
}

export function loadPending(store: KeyValueStore, now: Date): SubmitInput | null {
  try {
    const raw = store.getItem(PENDING_KEY);
    if (raw === null) {
      return null;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      try {
        store.removeItem(PENDING_KEY);
      } catch {
        // Ignore store errors
      }
      return null;
    }

    const validation = submitInputSchema.safeParse(parsed);
    if (!validation.success) {
      try {
        store.removeItem(PENDING_KEY);
      } catch {
        // Ignore store errors
      }
      return null;
    }

    if (!isSubmittableDate(validation.data.date, now)) {
      try {
        store.removeItem(PENDING_KEY);
      } catch {
        // Ignore store errors
      }
      return null;
    }

    return validation.data;
  } catch {
    return null;
  }
}

export function clearPending(store: KeyValueStore): void {
  try {
    store.removeItem(PENDING_KEY);
  } catch {
    // Ignore store errors
  }
}
