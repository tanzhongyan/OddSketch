import { describe, expect, it } from "vitest";
import {
  buildSeedCampaignPayload,
  countCodePoints,
  defaultRequestFormValues,
  mapServerRequestError,
  nextStepLabel,
  rejectConfirmCopy,
  validateReferenceImageFile,
} from "./request-helpers";

describe("admin requests view-models", () => {
  it("maps each Request status to its single next lifecycle button", () => {
    expect(nextStepLabel("draft")).toBe("Publish");
    expect(nextStepLabel("live")).toBe("Start voting");
    expect(nextStepLabel("voting")).toBe("Close voting");
    expect(nextStepLabel("closed")).toBe("Pin winners");
    expect(nextStepLabel("pinned")).toBeNull();
  });

  it("validates payload rules and drops link when requesterName is empty", () => {
    const values = {
      ...defaultRequestFormValues(new Date("2026-11-20T12:00:00.000Z")),
      description: "Draw a smiling ghost drinking cocoa",
      requesterName: "",
      link: "https://example.com",
    };
    const result = buildSeedCampaignPayload(values);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.requesterName).toBeNull();
      expect(result.data.link).toBeNull();
      expect(result.data.prizes.places).toHaveLength(3);
    }
  });

  it("maps server moderation error to the referenceImage field", () => {
    expect(mapServerRequestError("That picture was flagged by moderation")).toEqual({
      referenceImage: "That picture was flagged by moderation",
    });
    expect(countCodePoints("a".repeat(140))).toBe(140);
    expect(validateReferenceImageFile({ type: "image/gif", size: 1024 })).toContain("PNG, JPEG");
    expect(validateReferenceImageFile({ type: "image/png", size: 400_000 })).toContain("too large");
  });

  it("requires alt text when an existing draft reference picture URL is present without new upload bytes", () => {
    const values = {
      ...defaultRequestFormValues(new Date("2026-11-20T12:00:00.000Z")),
      description: "Draw a smiling ghost drinking cocoa",
      imageBase64: null,
      imagePreviewUrl: "/api/request-image/123",
      imageAlt: "   ",
    };
    const result = buildSeedCampaignPayload(values);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.imageAlt).toContain("Alt text is required");
    }
  });

  it("words the reject confirm with the short drawing id", () => {
    const copy = rejectConfirmCopy("0123456789abcdef");
    expect(copy.title).toBe("Reject drawing?");
    expect(copy.targetName).toBe("Drawing 01234567");
    expect(copy.confirmLabel).toBe("Reject drawing");
  });
});
