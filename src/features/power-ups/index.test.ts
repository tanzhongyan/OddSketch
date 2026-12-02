import { describe, expect, it } from "vitest";
import * as powerUps from "./index";

describe("power-ups feature barrel", () => {
  it("exports pure effects, peek helpers, and usePowerUp", () => {
    expect(powerUps.peekClassOf).toBeTypeOf("function");
    expect(powerUps.hintRows).toBeTypeOf("function");
    expect(powerUps.roundMsAfter).toBeTypeOf("function");
    expect(powerUps.costOf).toBeTypeOf("function");
    expect(powerUps.peekFileSchema).toBeDefined();
    expect(powerUps.peekSlug).toBeTypeOf("function");
    expect(powerUps.peekUrl).toBeTypeOf("function");
    expect(powerUps.fetchPeek).toBeTypeOf("function");
    expect(powerUps.usePowerUp).toBeTypeOf("function");
    expect(powerUps.powerUpErrorMessage).toBeTypeOf("function");
    expect(powerUps.PowerUpButton).toBeTypeOf("function");
    expect(powerUps.PeekPanel).toBeTypeOf("function");
    expect(powerUps.DepthHintList).toBeTypeOf("function");
  });
});
