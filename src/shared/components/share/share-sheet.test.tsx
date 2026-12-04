import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Dialog } from "~/shared/components/ui/dialog";
import { runShareAction, type ShareEnv } from "./actions";
import { type SharePayload, shareMessage, shareTargets } from "./payload";
import { ShareSheetBody, type ShareSheetBodyProps, trackOutcome } from "./share-sheet";

const payload: SharePayload = {
  title: "Share your dig",
  text: "Daily Dig #14 · 187 m · 🟫⬜🟦",
  url: "/daily",
  utm: { campaign: "daily_result" },
};

function body(over: Partial<ShareSheetBodyProps> = {}) {
  return renderToStaticMarkup(
    <Dialog open>
      <ShareSheetBody
        payload={payload}
        preview={{ status: "none", url: null, fileName: null }}
        canNativeShare={false}
        notice={null}
        fallbackText={null}
        onPick={() => {}}
        {...over}
      />
    </Dialog>,
  );
}

const file = new File(["png"], "card.png", { type: "image/png" });
const noImage = { file: null, load: async () => null };

function env(over: Partial<ShareEnv> = {}): ShareEnv {
  return {
    clipboard: { writeText: vi.fn(async () => {}) },
    download: vi.fn(),
    ...over,
  };
}

describe("ShareSheetBody", () => {
  it("renders every app target with a visible label, and Copy link", () => {
    const html = body();
    for (const label of ["WhatsApp", "Telegram", "Facebook", "X", "Instagram", "Copy link"]) {
      expect(html).toContain(`>${label}</span>`);
    }
  });

  it("opens the four web targets as new-tab links with the encoded share URL", () => {
    const html = body();
    for (const target of shareTargets) {
      if (target.kind !== "link") continue;
      const href = target.href(payload).replaceAll("&", "&amp;");
      expect(html).toContain(`href="${href}"`);
    }
    expect(html.match(/target="_blank"/g)).toHaveLength(4);
    expect(html.match(/rel="noopener noreferrer"/g)).toHaveLength(4);
  });

  it("hides More without navigator.share and shows it with", () => {
    expect(body()).not.toContain("More…");
    expect(body({ canNativeShare: true })).toContain(">More…</span>");
  });

  it("shows no preview without an image, a placeholder while it renders, then the picture and Save image", () => {
    expect(body()).not.toContain("Save image");
    expect(body({ preview: { status: "loading", url: null, fileName: null } })).toContain(
      'aria-busy="true"',
    );
    const ready = body({
      preview: { status: "ready", url: "blob:card", fileName: "card.png" },
    });
    expect(ready).toContain('src="blob:card"');
    expect(ready).toMatch(/<a[^>]*download="card.png"[^>]*>(<svg.*<\/svg>)?Save image<\/a>/);
  });

  it("shows the fallback box with the text when the clipboard fails", () => {
    const html = body({ fallbackText: "Daily Dig #14 https://x.test" });
    expect(html).toContain("<textarea");
    expect(html).toContain("Daily Dig #14 https://x.test</textarea>");
    expect(html).toContain("Copy this text and paste it where you like.");
  });

  it("announces a notice in a status region, on screen only when asked", () => {
    const quiet = body({ notice: { text: "Link copied.", visible: false } });
    expect(quiet).toMatch(/role="status" class="[^"]*sr-only[^"]*">Link copied\.</);
    const shown = body({ notice: { text: "Paste it.", visible: true } });
    expect(shown).toMatch(/role="status" class="(?![^"]*sr-only)[^"]*">Paste it\.</);
  });
});

describe("trackOutcome", () => {
  it("sends share_copied for a finished Copy link and nothing for other outcomes", () => {
    const send = vi.fn(async () => ({ tracked: true }));
    trackOutcome({ kind: "copied" }, send);
    expect(send).toHaveBeenCalledWith({ event: "share_copied" });
    send.mockClear();
    trackOutcome({ kind: "copy_failed", text: "x" }, send);
    trackOutcome({ kind: "shared" }, send);
    trackOutcome({ kind: "instagram", copied: true, text: "x" }, send);
    expect(send).not.toHaveBeenCalled();
  });
});

describe("runShareAction", () => {
  it("Copy link writes the text and the tagged URL to the clipboard", async () => {
    const e = env();
    expect(await runShareAction("copy", payload, e, noImage)).toEqual({ kind: "copied" });
    expect(e.clipboard?.writeText).toHaveBeenCalledWith(shareMessage(payload, "copy"));
  });

  it("Copy link returns the text for the fallback box when the clipboard refuses", async () => {
    const e = env({ clipboard: { writeText: async () => Promise.reject(new Error("denied")) } });
    expect(await runShareAction("copy", payload, e, noImage)).toEqual({
      kind: "copy_failed",
      text: shareMessage(payload, "copy"),
    });
  });

  it("Instagram copies the text and downloads the picture when files cannot be shared", async () => {
    const e = env();
    const out = await runShareAction("instagram", payload, e, {
      file: null,
      load: async () => file,
    });
    expect(out).toEqual({
      kind: "instagram",
      copied: true,
      text: shareMessage(payload, "instagram"),
    });
    expect(e.download).toHaveBeenCalledWith(file);
  });

  it("Instagram hands the ready picture to the device share menu when it takes files", async () => {
    const share = vi.fn(async () => {});
    const e = env({ share, canShare: () => true });
    await runShareAction("instagram", payload, e, { file, load: async () => file });
    expect(share).toHaveBeenCalledWith({ files: [file] });
    expect(e.download).not.toHaveBeenCalled();
  });

  it("More sends title, text, tagged URL and the picture when the device takes files", async () => {
    const share = vi.fn(async (_data: ShareData) => {});
    const e = env({ share, canShare: () => true });
    expect(await runShareAction("more", payload, e, { file, load: async () => file })).toEqual({
      kind: "shared",
    });
    const data = share.mock.calls[0]?.[0];
    expect(data?.files).toEqual([file]);
    expect(data?.text).toBe(payload.text);
    expect(new URL(data?.url ?? "").searchParams.get("utm_source")).toBe("more");
  });

  it("More leaves the picture out when the device cannot share files, and survives a dismiss", async () => {
    const share = vi.fn(async (_data: ShareData) =>
      Promise.reject(new DOMException("x", "AbortError")),
    );
    const e = env({ share, canShare: () => false });
    expect(await runShareAction("more", payload, e, { file, load: async () => file })).toEqual({
      kind: "cancelled",
    });
    expect(share.mock.calls[0]?.[0].files).toBeUndefined();
  });
});
