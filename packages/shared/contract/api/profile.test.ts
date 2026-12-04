import { describe, expect, it } from "vitest";
import { checkDisplayName, DISPLAY_NAME_MAX, DISPLAY_NAME_MIN, profileSchema } from "./profile";
import { routeContract } from "./routes";

describe("checkDisplayName", () => {
  it("accepts letters, numbers, spaces, underscores and hyphens, trimmed", () => {
    expect(checkDisplayName("  Pixel_Pal-7 ")).toEqual({ ok: true, name: "Pixel_Pal-7" });
    expect(checkDisplayName("Zoë 99")).toEqual({ ok: true, name: "Zoë 99" });
  });

  it("collapses runs of spaces inside the name", () => {
    expect(checkDisplayName("Big    Spoon")).toEqual({ ok: true, name: "Big Spoon" });
  });

  it("refuses a name shorter or longer than the limits after trimming", () => {
    expect(checkDisplayName("  ab  ")).toEqual({ ok: false, reason: "length" });
    expect(checkDisplayName("a".repeat(DISPLAY_NAME_MIN))).toMatchObject({ ok: true });
    expect(checkDisplayName("a".repeat(DISPLAY_NAME_MAX))).toMatchObject({ ok: true });
    expect(checkDisplayName("a".repeat(DISPLAY_NAME_MAX + 1))).toEqual({
      ok: false,
      reason: "length",
    });
  });

  it("refuses other characters", () => {
    for (const name of ["<script>", "hi!!", "dot.name", "emoji 🎨", "tab\tname"]) {
      expect(checkDisplayName(name), name).toEqual({ ok: false, reason: "characters" });
    }
  });

  it("refuses a name the profanity filter masks, also when joined by _ or -", () => {
    expect(checkDisplayName("big shit")).toEqual({ ok: false, reason: "blocked" });
    expect(checkDisplayName("SH1T_digger")).toEqual({ ok: false, reason: "blocked" });
    expect(checkDisplayName("Classic Bass")).toMatchObject({ ok: true });
  });
});

describe("profile contract", () => {
  it("profile.me carries a tag only as four lowercase hex digits or null", () => {
    const base = {
      id: "11111111-1111-4111-8111-111111111111",
      handle: "Moody Teapot 4821",
      linked: true,
      provider: "google",
      equipped: {
        tool: "wobble-spade",
        character: "blobby",
        pen: "plain-crayon",
        frame: "doodle-box",
      },
      wins: 0,
      matches: 0,
    };
    expect(profileSchema.safeParse({ ...base, tag: null }).success).toBe(true);
    expect(profileSchema.safeParse({ ...base, tag: "1111" }).success).toBe(true);
    expect(profileSchema.safeParse({ ...base, tag: "ZZZZ" }).success).toBe(false);
  });

  it("profile.rename is a protected write mutation", () => {
    expect(routeContract["profile.rename"]).toMatchObject({
      kind: "mutation",
      level: "protected",
      limit: "write",
    });
  });
});
