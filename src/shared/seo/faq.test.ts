import { describe, expect, it } from "vitest";
import { faqItems } from "./faq";

describe("faqItems", () => {
  it("answers the five questions the FAQ must cover", () => {
    const questions = faqItems.map((item) => item.question.toLowerCase());
    for (const topic of ["what is", "free", "daily", "rooms", "drawing"]) {
      expect(
        questions.some((q) => q.includes(topic)),
        topic,
      ).toBe(true);
    }
  });

  it("keeps every question unique and every answer short plain text", () => {
    expect(new Set(faqItems.map((item) => item.question)).size).toBe(faqItems.length);
    for (const item of faqItems) {
      expect(item.answer.length).toBeLessThanOrEqual(400);
      expect(item.answer).not.toMatch(/[<>]/);
    }
  });
});
