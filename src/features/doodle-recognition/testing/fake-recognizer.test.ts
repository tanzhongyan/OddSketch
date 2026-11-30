import { describe, expect, it } from "vitest";
import { blankImage, paintPoints, rectPoints } from "./canvas-fixtures";
import { createFakeRecognizer } from "./fake-recognizer";

const inked = paintPoints(blankImage(), rectPoints(50, 50, 100, 100)) as unknown as ImageData;
const blank = blankImage() as unknown as ImageData;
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

  it("answers nothing for a blank canvas and does not advance the script", async () => {
    const fake = createFakeRecognizer([pizza]);
    expect(await fake.recognizeDoodle(blank)).toEqual([]);
    expect(fake.calls).toBe(0);
  });

  it("rejects the load when told to", async () => {
    await expect(
      createFakeRecognizer([], { failLoad: true }).preloadRecognizer(),
    ).rejects.toThrow();
  });
});
