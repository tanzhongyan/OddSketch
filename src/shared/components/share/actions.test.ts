import { describe, expect, it, vi } from "vitest";
import { runShareAction, type ShareEnv, type ShareImage } from "./actions";
import { type SharePayload, shareMessage } from "./payload";

const payload: SharePayload = {
  title: "OddSketch",
  text: "I dug deep today.",
  url: "/daily",
  utm: { campaign: "daily" },
};

const file = new File(["png"], "dig.png", { type: "image/png" });

function domError(name: string): DOMException {
  return new DOMException("boom", name);
}

function imageWith(ready: File | null, loaded: File | null = ready): ShareImage {
  return { file: ready, load: vi.fn(async () => loaded) };
}

function envWith(overrides: Partial<ShareEnv> = {}): ShareEnv {
  return { download: vi.fn(), ...overrides };
}

describe("copy link", () => {
  it("copies the tagged link and reports copied", async () => {
    const writeText = vi.fn(async () => {});
    const outcome = await runShareAction(
      "copy",
      payload,
      envWith({ clipboard: { writeText } }),
      imageWith(null),
    );
    expect(outcome).toEqual({ kind: "copied" });
    expect(writeText).toHaveBeenCalledWith(shareMessage(payload, "copy"));
    expect(shareMessage(payload, "copy")).toContain("utm_source=copy&utm_medium=share");
  });

  it("reports copy_failed with the text when the clipboard is missing", async () => {
    const outcome = await runShareAction("copy", payload, envWith(), imageWith(null));
    expect(outcome).toMatchObject({ kind: "copy_failed", text: expect.stringContaining("/daily") });
  });

  it("reports copy_failed when the clipboard write rejects", async () => {
    const outcome = await runShareAction(
      "copy",
      payload,
      envWith({
        clipboard: { writeText: vi.fn(async () => Promise.reject(new Error("denied"))) },
      }),
      imageWith(null),
    );
    expect(outcome.kind).toBe("copy_failed");
  });
});

describe("More (device share menu)", () => {
  it("is cancelled when the browser has no share API", async () => {
    const outcome = await runShareAction("more", payload, envWith(), imageWith(file));
    expect(outcome).toEqual({ kind: "cancelled" });
  });

  it("shares the link and the picture when the device can share files", async () => {
    const share = vi.fn(async () => {});
    const outcome = await runShareAction(
      "more",
      payload,
      envWith({ share, canShare: () => true }),
      imageWith(file),
    );
    expect(outcome).toEqual({ kind: "shared" });
    expect(share).toHaveBeenCalledWith(
      expect.objectContaining({ files: [file], url: expect.stringContaining("utm_source=more") }),
    );
  });

  it("shares without the picture when the device cannot share files", async () => {
    const share = vi.fn(async () => {});
    await runShareAction(
      "more",
      payload,
      envWith({ share, canShare: () => false }),
      imageWith(file),
    );
    expect(share).toHaveBeenCalledWith(expect.not.objectContaining({ files: expect.anything() }));
  });

  it("treats a rejected share, such as the user cancelling, as cancelled", async () => {
    const share = vi.fn(async () => Promise.reject(domError("AbortError")));
    const outcome = await runShareAction(
      "more",
      payload,
      envWith({ share, canShare: () => true }),
      imageWith(null),
    );
    expect(outcome).toEqual({ kind: "cancelled" });
  });
});

describe("Instagram", () => {
  it("copies the text and shares the ready picture through the device menu", async () => {
    const share = vi.fn(async () => {});
    const writeText = vi.fn(async () => {});
    const env = envWith({ share, canShare: () => true, clipboard: { writeText } });
    const outcome = await runShareAction("instagram", payload, env, imageWith(file));
    expect(outcome).toMatchObject({ kind: "instagram", copied: true });
    expect(share).toHaveBeenCalledWith({ files: [file] });
    expect(env.download).not.toHaveBeenCalled();
  });

  it("does not download when the user dismisses the share menu", async () => {
    const env = envWith({
      share: vi.fn(async () => Promise.reject(domError("AbortError"))),
      canShare: () => true,
    });
    const outcome = await runShareAction("instagram", payload, env, imageWith(file));
    expect(outcome).toMatchObject({ kind: "instagram", copied: false });
    expect(env.download).not.toHaveBeenCalled();
  });

  it("downloads the picture when the share menu fails with a real error", async () => {
    const env = envWith({
      share: vi.fn(async () => Promise.reject(domError("NotAllowedError"))),
      canShare: () => true,
    });
    await runShareAction("instagram", payload, env, imageWith(file));
    expect(env.download).toHaveBeenCalledWith(file);
  });

  it("renders the picture on demand when it is not ready yet", async () => {
    const env = envWith();
    const image = imageWith(null, file);
    const outcome = await runShareAction("instagram", payload, env, image);
    expect(image.load).toHaveBeenCalledTimes(1);
    expect(env.download).toHaveBeenCalledWith(file);
    expect(outcome).toMatchObject({ kind: "instagram", copied: false });
  });

  it("downloads nothing when the picture cannot be rendered", async () => {
    const env = envWith();
    await runShareAction("instagram", payload, env, imageWith(null, null));
    expect(env.download).not.toHaveBeenCalled();
  });
});
