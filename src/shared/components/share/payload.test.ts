import { clientAnalyticsEvents } from "@repo/shared/analytics";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { type SharePayload, shareMessage, shareTargets, shareUrl, withUtm } from "./payload";

const payload: SharePayload = {
  title: "Share your dig",
  text: "Daily Dig #14 · 187 m · 🟫⬜🟦",
  url: "/daily",
  utm: { campaign: "daily_result" },
};

const linkTarget = (id: string) => {
  const target = shareTargets.find((t) => t.id === id);
  if (target?.kind !== "link") throw new Error(`${id} is not a link target`);
  return target;
};

describe("withUtm", () => {
  it("adds the source, medium and campaign", () => {
    const url = new URL(withUtm("https://oddsketch.io/daily", "whatsapp", "daily_result"));
    expect(url.searchParams.get("utm_source")).toBe("whatsapp");
    expect(url.searchParams.get("utm_medium")).toBe("share");
    expect(url.searchParams.get("utm_campaign")).toBe("daily_result");
    expect(url.pathname).toBe("/daily");
  });

  it("keeps an existing query and replaces an older UTM", () => {
    const url = new URL(withUtm("https://oddsketch.io/rooms?x=1&utm_source=old", "x", "room"));
    expect(url.searchParams.get("x")).toBe("1");
    expect(url.searchParams.getAll("utm_source")).toEqual(["x"]);
  });
});

describe("shareUrl", () => {
  it("resolves a path against the site origin and tags the target", () => {
    const url = new URL(shareUrl(payload, "copy"));
    expect(url.pathname).toBe("/daily");
    expect(url.searchParams.get("utm_source")).toBe("copy");
  });

  it.each(["https://evil.example/daily", "//evil.example/daily", "javascript:alert(1)"])(
    "refuses a URL that leaves the site origin: %s",
    (url) => {
      expect(() => shareUrl({ ...payload, url }, "copy")).toThrow(/origin/);
    },
  );
});

describe("shareMessage", () => {
  it("is the text, a space and the tagged URL", () => {
    expect(shareMessage(payload, "instagram")).toBe(
      `${payload.text} ${shareUrl(payload, "instagram")}`,
    );
  });
});

describe("shareTargets", () => {
  it("lists the app targets, then Copy link and More, each with a label", () => {
    expect(shareTargets.map((t) => t.id)).toEqual([
      "whatsapp",
      "telegram",
      "facebook",
      "x",
      "instagram",
      "copy",
      "more",
    ]);
    for (const target of shareTargets) expect(target.label.length).toBeGreaterThan(0);
  });

  it("builds the WhatsApp link with the text and tagged URL in one parameter", () => {
    const href = new URL(linkTarget("whatsapp").href(payload));
    expect(href.origin + href.pathname).toBe("https://api.whatsapp.com/send");
    expect(href.searchParams.get("text")).toBe(shareMessage(payload, "whatsapp"));
  });

  it("builds the Telegram link with separate url and text", () => {
    const href = new URL(linkTarget("telegram").href(payload));
    expect(href.origin + href.pathname).toBe("https://t.me/share/url");
    expect(href.searchParams.get("url")).toBe(shareUrl(payload, "telegram"));
    expect(href.searchParams.get("text")).toBe(payload.text);
  });

  it("builds the Facebook link with the tagged URL only", () => {
    const href = new URL(linkTarget("facebook").href(payload));
    expect(href.origin + href.pathname).toBe("https://www.facebook.com/sharer/sharer.php");
    expect(href.searchParams.get("u")).toBe(shareUrl(payload, "facebook"));
    expect(href.searchParams.has("text")).toBe(false);
  });

  it("builds the X link with text and url", () => {
    const href = new URL(linkTarget("x").href(payload));
    expect(href.origin + href.pathname).toBe("https://x.com/intent/post");
    expect(href.searchParams.get("text")).toBe(payload.text);
    expect(href.searchParams.get("url")).toBe(shareUrl(payload, "x"));
  });

  it("round-trips any unicode text through every link target", () => {
    fc.assert(
      fc.property(fc.string({ unit: "grapheme", maxLength: 80 }), (text) => {
        const p = { ...payload, text };
        for (const id of ["whatsapp", "telegram", "x"]) {
          const encoded = linkTarget(id).href(p).split("text=")[1]?.split("&")[0] ?? "";
          const expected = id === "whatsapp" ? shareMessage(p, "whatsapp") : text;
          expect(decodeURIComponent(encoded)).toBe(expected);
        }
      }),
    );
  });
});

describe("analytics taxonomy", () => {
  it("lets the browser send share_opened and share_target", () => {
    expect(clientAnalyticsEvents.options).toContain("share_opened");
    expect(clientAnalyticsEvents.options).toContain("share_target");
  });
});
