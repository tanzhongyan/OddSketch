import type { Stroke } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { createFakeRecognizer } from "./fake-recognizer";

const inked: Stroke[] = [
  {
    color: 1,
    size: 2,
    points: [
      [50, 50, 0],
      [100, 100, 10],
    ],
  },
];
const erased: Stroke[] = [
  {
    color: 0,
    size: 5,
    points: [
      [50, 50, 0],
      [100, 100, 10],
    ],
  },
];
const pizza = [{ label: "pizza", confidence: 0.6 }];
const bread = [{ label: "bread", confidence: 0.3 }];

describe("createFakeRecognizer", () => {
  it("plays the script in order and repeats the last answer", async () => {
    const fake = createFakeRecognizer([pizza, bread]);
    expect(await fake.recognizeDoodle(inked)).toEqual(pizza);
    expect(await fake.recognizeDoodle(inked)).toEqual(bread);
    expect(await fake.recognizeDoodle(inked)).toEqual(bread);
    expect(fake.calls).toBe(3);
  });

  it("answers nothing without ink and does not advance the script", async () => {
    const fake = createFakeRecognizer([pizza]);
    expect(await fake.recognizeDoodle([])).toEqual([]);
    expect(await fake.recognizeDoodle(erased)).toEqual([]);
    expect(fake.calls).toBe(0);
  });

  it("rejects the load when told to", async () => {
    await expect(
      createFakeRecognizer([], { failLoad: true }).preloadRecognizer(),
    ).rejects.toThrow();
  });
});
