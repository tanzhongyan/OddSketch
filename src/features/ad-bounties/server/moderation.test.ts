import { fixtureDrawing } from "@repo/shared/contract/fixtures/routes";
import { describe, expect, it } from "vitest";
import { moderateAd, moderateImage, REPORT_AUTO_HIDE_THRESHOLD } from "./moderation";

describe("moderateAd", () => {
  it("routes Request drawings to staff review as pending", async () => {
    await expect(moderateAd({ strokes: fixtureDrawing })).resolves.toBe("pending");
  });
});

describe("moderateImage", () => {
  const image = { bytes: new Uint8Array([1, 2, 3]), contentType: "image/webp" };

  it("accepts uploaded reference pictures as clean", async () => {
    await expect(moderateImage(image)).resolves.toBe("clean");
  });
});

it("hides a drawing at 3 reports", () => {
  expect(REPORT_AUTO_HIDE_THRESHOLD).toBe(3);
});
