import { type ShareActionId, type SharePayload, shareMessage, shareUrl } from "./payload";

/** The browser features an action needs, passed in so each path runs without a browser. */
export interface ShareEnv {
  clipboard?: { writeText: (text: string) => Promise<void> };
  share?: (data: ShareData) => Promise<void>;
  canShare?: (data: ShareData) => boolean;
  download: (file: File) => void;
}

/** The picture: `file` once rendered, `load` to wait for it. */
export interface ShareImage {
  file: File | null;
  load: () => Promise<File | null>;
}

export type ShareOutcome =
  | { kind: "copied" }
  | { kind: "copy_failed"; text: string }
  | { kind: "instagram"; copied: boolean; text: string }
  | { kind: "shared" }
  | { kind: "cancelled" };

async function copy(env: ShareEnv, text: string): Promise<boolean> {
  try {
    if (!env.clipboard) return false;
    await env.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function canShareFile(env: ShareEnv, file: File | null): file is File {
  return file !== null && env.share !== undefined && env.canShare?.({ files: [file] }) === true;
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

/** Copy link, Instagram or More. The device share menu takes the picture only once it is ready. */
export async function runShareAction(
  id: ShareActionId,
  payload: SharePayload,
  env: ShareEnv,
  image: ShareImage,
): Promise<ShareOutcome> {
  if (id === "more") {
    if (!env.share) return { kind: "cancelled" };
    const data: ShareData = {
      title: payload.title,
      text: payload.text,
      url: shareUrl(payload, "more"),
    };
    if (canShareFile(env, image.file)) data.files = [image.file];
    try {
      await env.share(data);
      return { kind: "shared" };
    } catch {
      return { kind: "cancelled" };
    }
  }
  const text = shareMessage(payload, id);
  const copied = await copy(env, text);
  if (id === "copy") return copied ? { kind: "copied" } : { kind: "copy_failed", text };

  const ready = image.file;
  if (canShareFile(env, ready) && env.share) {
    try {
      await env.share({ files: [ready] });
      return { kind: "instagram", copied, text };
    } catch (error) {
      if (isAbort(error)) return { kind: "instagram", copied, text };
    }
  }
  const file = ready ?? (await image.load());
  if (file) env.download(file);
  return { kind: "instagram", copied, text };
}
