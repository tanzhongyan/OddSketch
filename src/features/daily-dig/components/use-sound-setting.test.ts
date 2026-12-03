import { describe, expect, it } from "vitest";
import { readSoundSetting, SOUND_KEY, writeSoundSetting } from "./use-sound-setting";

function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
  };
}

describe("dig sound setting", () => {
  it("is off when nothing is saved or there is no storage", () => {
    expect(readSoundSetting(memoryStore())).toBe(false);
    expect(readSoundSetting(null)).toBe(false);
  });

  it("reads only the saved on value as on", () => {
    expect(readSoundSetting(memoryStore({ [SOUND_KEY]: "on" }))).toBe(true);
    expect(readSoundSetting(memoryStore({ [SOUND_KEY]: "off" }))).toBe(false);
    expect(readSoundSetting(memoryStore({ [SOUND_KEY]: "maybe" }))).toBe(false);
  });

  it("saves the choice under the shared key and reads it back", () => {
    const store = memoryStore();
    writeSoundSetting(true, store);
    expect(store.data.get(SOUND_KEY)).toBe("on");
    expect(readSoundSetting(store)).toBe(true);
    writeSoundSetting(false, store);
    expect(readSoundSetting(store)).toBe(false);
  });

  it("does not throw when storage is blocked", () => {
    const blocked = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    };
    expect(readSoundSetting(blocked)).toBe(false);
    expect(() => writeSoundSetting(true, blocked)).not.toThrow();
  });
});
