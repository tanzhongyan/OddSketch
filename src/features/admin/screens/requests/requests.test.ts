import type { RequestRow } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import {
  buildSeedCampaignPayload,
  countCodePoints,
  defaultRequestFormValues,
  mapServerRequestError,
  nextStepLabel,
  prefilledRequestFormValues,
  type RequestFormValues,
  rejectConfirmCopy,
  requestPrefillFrom,
  requestRowToFormValues,
  validateReferenceImageDimensions,
  validateReferenceImageFile,
} from "./request-helpers";

const NOW = new Date("2026-11-20T12:00:00.000Z");

/** A form that passes every check; each test overrides only the field it probes. */
function validValues(overrides: Partial<RequestFormValues> = {}): RequestFormValues {
  return {
    ...defaultRequestFormValues(NOW),
    description: "Draw a ghost",
    ...overrides,
  };
}

function expectError(values: RequestFormValues, field: string) {
  const result = buildSeedCampaignPayload(values);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.errors).toHaveProperty(field);
  return result.ok ? {} : result.errors;
}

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

describe("request form defaults and prefill", () => {
  it("starts an hour out, runs 48 hours, then 48 hours of voting", () => {
    expect(defaultRequestFormValues(NOW)).toEqual({
      description: "",
      requesterName: "",
      link: "",
      entryPoints: "50",
      places: [
        { cosmeticId: "espresso-auger", points: "300" },
        { cosmeticId: "espresso-auger", points: "150" },
        { cosmeticId: "espresso-auger", points: "" },
      ],
      startsAt: "2026-11-20T13:00",
      endsAt: "2026-11-22T13:00",
      votingEndsAt: "2026-11-24T13:00",
      slots: "6",
      imageBase64: null,
      imagePreviewUrl: null,
      imageAlt: "",
    });
  });

  it("counts code points, not UTF-16 units, after trimming", () => {
    expect(countCodePoints("😀é  ")).toBe(2);
    expect(countCodePoints("abc")).toBe(3);
    expect(countCodePoints("   ")).toBe(0);
  });

  it("applies a prefill: idea on one line, brand and website trimmed", () => {
    const values = prefilledRequestFormValues(
      { brand: "  Acme ", website: " https://acme.test ", idea: "Draw\n  a   ghost " },
      NOW,
    );
    expect(values.description).toBe("Draw a ghost");
    expect(values.requesterName).toBe("Acme");
    expect(values.link).toBe("https://acme.test");
    expect(values.slots).toBe("6");
  });

  it("keeps the blank defaults when the prefill is empty", () => {
    const values = prefilledRequestFormValues({}, NOW);
    expect(values).toEqual(defaultRequestFormValues(NOW));
  });

  it("reads the first search param value, drops blanks and caps the length at 1000", () => {
    expect(requestPrefillFrom({ brand: ["Acme", "Other"], idea: "  " })).toEqual({ brand: "Acme" });
    expect(requestPrefillFrom({ brand: ["  ", "Second"] })).toEqual({});
    expect(requestPrefillFrom({ website: undefined, other: "ignored" })).toEqual({});
    expect(requestPrefillFrom({ idea: "x".repeat(1500) })).toEqual({ idea: "x".repeat(1000) });
  });

  it("maps a saved request row back onto form strings, with blanks for null fields", () => {
    const row = {
      description: "Draw a ghost",
      requesterName: "Acme",
      link: "https://acme.test",
      prizes: {
        entryPoints: 50,
        places: [
          { place: 1, cosmeticId: "espresso-auger", points: 300 },
          { place: 2, cosmeticId: "espresso-auger", points: null },
        ],
      },
      startsAt: "2026-11-20T13:00:00.000Z",
      endsAt: "2026-11-22T13:00:00.000Z",
      votingEndsAt: "2026-11-24T13:00:00.000Z",
      slots: 6,
      referenceImage: { url: "https://img.test/a.png", alt: "A ghost" },
    } as unknown as RequestRow;
    expect(requestRowToFormValues(row)).toEqual({
      description: "Draw a ghost",
      requesterName: "Acme",
      link: "https://acme.test",
      entryPoints: "50",
      places: [
        { cosmeticId: "espresso-auger", points: "300" },
        { cosmeticId: "espresso-auger", points: "" },
      ],
      startsAt: "2026-11-20T13:00",
      endsAt: "2026-11-22T13:00",
      votingEndsAt: "2026-11-24T13:00",
      slots: "6",
      imageBase64: null,
      imagePreviewUrl: "https://img.test/a.png",
      imageAlt: "A ghost",
    });
  });

  it("leaves blanks for a row with no requester, link or picture and an unreadable date", () => {
    const row = {
      description: "x",
      requesterName: null,
      link: null,
      prizes: { entryPoints: 0, places: [] },
      startsAt: "not-a-date",
      endsAt: "2026-11-22T13:00:00.000Z",
      votingEndsAt: "2026-11-24T13:00:00.000Z",
      slots: 1,
      referenceImage: null,
    } as unknown as RequestRow;
    const values = requestRowToFormValues(row);
    expect(values).toMatchObject({
      requesterName: "",
      link: "",
      startsAt: "",
      imagePreviewUrl: null,
      imageAlt: "",
    });
  });
});

describe("buildSeedCampaignPayload", () => {
  it("builds the full payload from a valid form", () => {
    const result = buildSeedCampaignPayload(validValues({ description: "  Draw a ghost  " }));
    expect(result).toEqual({
      ok: true,
      data: {
        description: "Draw a ghost",
        requesterName: null,
        link: null,
        prizes: {
          entryPoints: 50,
          places: [
            { place: 1, cosmeticId: "espresso-auger", points: 300 },
            { place: 2, cosmeticId: "espresso-auger", points: 150 },
            { place: 3, cosmeticId: "espresso-auger", points: null },
          ],
        },
        referenceImage: null,
        startsAt: "2026-11-20T13:00:00.000Z",
        endsAt: "2026-11-22T13:00:00.000Z",
        votingEndsAt: "2026-11-24T13:00:00.000Z",
        slots: 6,
      },
    });
  });

  it("requires a description, accepts exactly 140 code points and rejects 141 and line breaks", () => {
    expect(expectError(validValues({ description: "   " }), "description").description).toBe(
      "Description is required.",
    );
    expect(buildSeedCampaignPayload(validValues({ description: "a".repeat(140) })).ok).toBe(true);
    expect(
      expectError(validValues({ description: "a".repeat(141) }), "description").description,
    ).toBe("At most 140 characters.");
    expect(expectError(validValues({ description: "one\ntwo" }), "description").description).toBe(
      "Use one line with no line breaks.",
    );
  });

  it("keeps the requester link only with a name, and only when it starts with https://", () => {
    expect(
      expectError(validValues({ requesterName: "Acme", link: "http://acme.test" }), "link").link,
    ).toBe("Requester link must start with https://");
    const named = buildSeedCampaignPayload(
      validValues({ requesterName: " Acme ", link: "https://acme.test" }),
    );
    expect(named).toMatchObject({
      ok: true,
      data: { requesterName: "Acme", link: "https://acme.test" },
    });
    const unnamed = buildSeedCampaignPayload(validValues({ link: "http://acme.test" }));
    expect(unnamed).toMatchObject({ ok: true, data: { requesterName: null, link: null } });
  });

  it("accepts entry points from 0 to 200 and rejects 201, fractions and text", () => {
    for (const ok of ["0", "200"]) {
      expect(buildSeedCampaignPayload(validValues({ entryPoints: ok })).ok).toBe(true);
    }
    for (const bad of ["-1", "201", "1.5", "abc"]) {
      expectError(validValues({ entryPoints: bad }), "entryPoints");
    }
  });

  it("accepts 1 to 12 slots and rejects slots below 1 or above 12", () => {
    const oneSlot = validValues({ slots: "1", places: [{ cosmeticId: "x", points: "" }] });
    expect(buildSeedCampaignPayload(oneSlot).ok).toBe(true);
    expect(buildSeedCampaignPayload(validValues({ slots: "12" })).ok).toBe(true);
    expectError(validValues({ slots: "0" }), "slots");
    expectError(validValues({ slots: "13" }), "slots");
  });

  it("limits prize places to 1-3 and to no more than the slot count", () => {
    const place = { cosmeticId: "espresso-auger", points: "" };
    expect(expectError(validValues({ places: [] }), "places").places).toBe(
      "Provide 1 to 3 prize places.",
    );
    expect(
      expectError(validValues({ places: [place, place, place, place] }), "places").places,
    ).toBe("Provide 1 to 3 prize places.");
    expect(
      expectError(validValues({ slots: "2", places: [place, place, place] }), "places").places,
    ).toBe("No more prize places than slots.");
  });

  it("rejects a blank cosmetic id and bonus points outside 1-500", () => {
    expect(
      expectError(validValues({ places: [{ cosmeticId: "  ", points: "" }] }), "places").places,
    ).toBe("Every prize place needs a cosmetic id.");
    for (const bad of ["0", "501", "1.5", "abc"]) {
      expect(
        expectError(validValues({ places: [{ cosmeticId: "x", points: bad }] }), "places").places,
      ).toBe("Place bonus points must be a whole number from 1 to 500.");
    }
    for (const ok of ["1", "500", " "]) {
      expect(
        buildSeedCampaignPayload(validValues({ places: [{ cosmeticId: "x", points: ok }] })).ok,
      ).toBe(true);
    }
  });

  it("requires alt text for an attached picture, trimmed into the payload", () => {
    expect(
      expectError(validValues({ imageBase64: "AAAA", imageAlt: "  " }), "imageAlt").imageAlt,
    ).toBe("Alt text is required when a reference picture is attached.");
    expect(
      expectError(
        validValues({ imagePreviewUrl: "https://img.test/a.png", imageAlt: "" }),
        "imageAlt",
      ).imageAlt,
    ).toBe("Alt text is required when a reference picture is attached.");
    const withPicture = buildSeedCampaignPayload(
      validValues({ imageBase64: "AAAA", imageAlt: " Ghost " }),
    );
    expect(withPicture).toMatchObject({
      ok: true,
      data: { referenceImage: { base64: "AAAA", alt: "Ghost" } },
    });
  });

  it("drops a stored picture URL from the payload (only new base64 is sent)", () => {
    const result = buildSeedCampaignPayload(
      validValues({ imagePreviewUrl: "https://img.test/a.png", imageAlt: "Ghost" }),
    );
    expect(result).toMatchObject({ ok: true, data: { referenceImage: null } });
  });

  it("requires a valid start, an end after the start, and voting after the end", () => {
    expect(expectError(validValues({ startsAt: "" }), "startsAt").startsAt).toBe(
      "Enter a valid draw start date and time.",
    );
    expect(expectError(validValues({ startsAt: "nope" }), "startsAt").startsAt).toBe(
      "Enter a valid draw start date and time.",
    );
    expect(expectError(validValues({ endsAt: "" }), "endsAt").endsAt).toBe(
      "Enter a valid draw end date and time.",
    );
    expect(expectError(validValues({ endsAt: "2026-11-20T13:00" }), "endsAt").endsAt).toBe(
      "Draw end must be after draw start.",
    );
    expect(expectError(validValues({ votingEndsAt: "nope" }), "votingEndsAt").votingEndsAt).toBe(
      "Enter a valid voting end date and time.",
    );
    expect(
      expectError(validValues({ votingEndsAt: "2026-11-22T13:00" }), "votingEndsAt").votingEndsAt,
    ).toBe("Voting end must be after draw end.");
  });

  it("returns every field error at once", () => {
    const errors = expectError(
      validValues({ description: "", entryPoints: "999", slots: "0", startsAt: "" }),
      "description",
    );
    expect(Object.keys(errors).sort()).toEqual([
      "description",
      "entryPoints",
      "places",
      "slots",
      "startsAt",
    ]);
  });
});

describe("mapServerRequestError", () => {
  it.each([
    ["Picture rejected by moderation", "referenceImage"],
    ["Image type not allowed", "referenceImage"],
    ["alt text is required", "imageAlt"],
    ["description is too long", "description"],
    ["requester link must be https", "link"],
    ["votingEndsAt must be after endsAt", "votingEndsAt"],
    ["endsAt must be after startsAt", "endsAt"],
    ["startsAt is in the past", "startsAt"],
    ["slots out of range", "slots"],
    ["prize place bonus invalid", "places"],
    ["cosmetic not found", "places"],
  ])("maps %j to the %s field", (message, field) => {
    expect(mapServerRequestError(message)).toEqual({ [field]: message });
  });

  it("falls back to the form-level error for an unknown message", () => {
    expect(mapServerRequestError("Something unexpected")).toEqual({
      form: "Something unexpected",
    });
  });
});

describe("reference picture checks", () => {
  it("accepts PNG, JPEG and WebP up to 256 KiB and rejects other types and sizes", () => {
    expect(validateReferenceImageFile({ type: "image/png", size: 262_144 })).toBeNull();
    expect(validateReferenceImageFile({ type: "image/jpeg", size: 1 })).toBeNull();
    expect(validateReferenceImageFile({ type: "image/webp", size: 0 })).toBeNull();
    expect(validateReferenceImageFile({ type: "image/gif", size: 10 })).toBe(
      "Choose a PNG, JPEG, or WebP picture.",
    );
    expect(validateReferenceImageFile({ type: "image/png", size: 262_145 })).toBe(
      "Picture is too large (max 256 KiB).",
    );
  });

  it("accepts pictures up to 1024 px per side and names the size when either side is larger", () => {
    expect(validateReferenceImageDimensions(1024, 1024)).toBeNull();
    expect(validateReferenceImageDimensions(1025, 10)).toBe(
      "Picture must be at most 1024 px on each side (got 1025×10).",
    );
    expect(validateReferenceImageDimensions(10, 1025)).toBe(
      "Picture must be at most 1024 px on each side (got 10×1025).",
    );
  });
});

describe("rejectConfirmCopy", () => {
  it("names the drawing by the first 8 characters of its id", () => {
    expect(rejectConfirmCopy("abcdef12-3456-7890-aaaa-bbbbccccdddd")).toEqual({
      title: "Reject drawing?",
      confirmLabel: "Reject drawing",
      targetName: "Drawing abcdef12",
      description:
        "Removes this drawing from the queue and from voting. It cannot be restored from the queue.",
    });
  });
});

// BUG? blank Entry points is read as 0 (Number("") === 0), so an empty field saves 0 free entries.
// Left as it is: unclear whether blank should be rejected or mean 0.
it.todo(
  "BUG? blank entry points saves 0 instead of being rejected (requests-helpers buildSeedCampaignPayload)",
);

describe("buildSeedCampaignPayload requester link without a link", () => {
  it("keeps the requester name and sends a null link when the link is left blank", () => {
    const result = buildSeedCampaignPayload(validValues({ requesterName: " Acme ", link: "   " }));
    expect(result).toMatchObject({ ok: true, data: { requesterName: "Acme", link: null } });
  });
});
