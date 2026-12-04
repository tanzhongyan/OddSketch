"use client";

import { track } from "@repo/shared/analytics";
import { Download } from "lucide-react";
import { type Ref, useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { focusOutline } from "~/shared/components/crayon/focus";
import { Button, buttonVariants } from "~/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/shared/components/ui/dialog";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { Textarea } from "~/shared/components/ui/textarea";
import { cn } from "~/shared/lib/utils";
import { runShareAction, type ShareEnv, type ShareOutcome } from "./actions";
import { ShareLogo } from "./logos";
import { type SharePayload, type ShareTarget, shareTargets } from "./payload";

export interface SharePreview {
  status: "none" | "loading" | "ready" | "failed";
  url: string | null;
  fileName: string | null;
}

export interface ShareNotice {
  text: string;
  visible: boolean;
}

export interface ShareSheetBodyProps {
  payload: SharePayload;
  preview: SharePreview;
  canNativeShare: boolean;
  /** Read out in the sheet's status region; `visible` also shows it on screen. */
  notice: ShareNotice | null;
  fallbackText: string | null;
  onPick: (target: ShareTarget) => void;
  fallbackRef?: Ref<HTMLTextAreaElement>;
}

const tileClass = cn(
  "flex min-h-11 w-full flex-col items-center gap-1.5 rounded-xl px-1 py-1.5 text-sm text-foreground no-underline",
  "transition-transform duration-100 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-none",
  focusOutline,
);

/**
 * The sheet's contents. Exported so it renders without the Dialog portal, which server-renders
 * nothing.
 */
export function ShareSheetBody({
  payload,
  preview,
  canNativeShare,
  notice,
  fallbackText,
  onPick,
  fallbackRef,
}: ShareSheetBodyProps) {
  const targets = shareTargets.filter((t) => t.id !== "more" || canNativeShare);
  return (
    <>
      <DialogHeader className="pr-10">
        <DialogTitle className="text-2xl font-normal">{payload.title}</DialogTitle>
        <DialogDescription className="text-base text-foreground">{payload.text}</DialogDescription>
      </DialogHeader>

      {preview.status === "none" ? null : (
        <div className="flex flex-col items-center gap-2">
          {preview.status === "ready" && preview.url ? (
            // biome-ignore lint/performance/noImgElement: a local blob URL cannot go through next/image.
            <img
              src={preview.url}
              alt="Your share card"
              className="aspect-[4/5] h-[min(34dvh,280px)] w-auto rounded-lg border-3 border-border"
            />
          ) : preview.status === "failed" ? (
            <p className="m-0 text-sm text-muted-foreground">The picture could not be made.</p>
          ) : (
            <Skeleton
              aria-busy="true"
              aria-label="Making the picture"
              className="aspect-[4/5] h-[min(34dvh,280px)] rounded-lg border-3 border-dashed border-border"
            />
          )}
          {preview.status === "ready" && preview.url && preview.fileName ? (
            <a
              href={preview.url}
              download={preview.fileName}
              className={cn(
                buttonVariants({ variant: "outline" }),
                "min-h-11 gap-2 px-4 text-base",
              )}
            >
              <Download aria-hidden="true" className="size-4" />
              Save image
            </a>
          ) : null}
        </div>
      )}

      <ul aria-label="Share to" className="m-0 grid list-none grid-cols-4 gap-x-1 gap-y-2 p-0">
        {targets.map((target) => (
          <li key={target.id} className="flex">
            {target.kind === "link" ? (
              <a
                href={target.href(payload)}
                target="_blank"
                rel="noopener noreferrer"
                className={tileClass}
                onClick={() => onPick(target)}
              >
                <ShareLogo id={target.id} />
                <span>{target.label}</span>
              </a>
            ) : (
              <Button
                variant="ghost"
                className={cn(tileClass, "h-auto font-normal hover:bg-transparent")}
                onClick={() => onPick(target)}
              >
                <ShareLogo id={target.id} />
                <span>{target.label}</span>
              </Button>
            )}
          </li>
        ))}
      </ul>

      {fallbackText !== null ? (
        <div className="flex flex-col gap-1">
          <label htmlFor="share-fallback" className="text-sm text-muted-foreground">
            Copy this text and paste it where you like.
          </label>
          <Textarea id="share-fallback" ref={fallbackRef} readOnly rows={3} value={fallbackText} />
        </div>
      ) : null}
      <p role="status" className={cn("m-0 text-sm", notice?.visible ? null : "sr-only")}>
        {notice?.text}
      </p>
    </>
  );
}

function browserEnv(): ShareEnv {
  return {
    clipboard: navigator.clipboard,
    share: typeof navigator.share === "function" ? navigator.share.bind(navigator) : undefined,
    canShare:
      typeof navigator.canShare === "function" ? navigator.canShare.bind(navigator) : undefined,
    download: (file) => {
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    },
  };
}

type RenderImage = NonNullable<SharePayload["image"]>;

/** Renders the payload's picture once per image function, starting the first time the sheet opens. */
function useShareImage(render: SharePayload["image"], open: boolean) {
  const pending = useRef<{ render: RenderImage; promise: Promise<File | null> } | null>(null);
  const [result, setResult] = useState<{
    render: RenderImage;
    file: File | null;
    url: string | null;
  } | null>(null);

  const load = useCallback(() => {
    if (!render) return Promise.resolve(null);
    if (pending.current?.render !== render) {
      pending.current = { render, promise: render().catch(() => null) };
    }
    return pending.current.promise;
  }, [render]);

  useEffect(() => {
    if (!open || !render || result?.render === render) return;
    let live = true;
    void load().then((file) => {
      if (live) setResult({ render, file, url: file ? URL.createObjectURL(file) : null });
    });
    return () => {
      live = false;
    };
  }, [open, render, load, result]);

  useEffect(
    () => () => {
      if (result?.url) URL.revokeObjectURL(result.url);
    },
    [result],
  );

  const current = render && result?.render === render ? result : null;
  const preview: SharePreview = !render
    ? { status: "none", url: null, fileName: null }
    : !current
      ? { status: "loading", url: null, fileName: null }
      : current.file && current.url
        ? { status: "ready", url: current.url, fileName: current.file.name }
        : { status: "failed", url: null, fileName: null };
  return { preview, file: current?.file ?? null, load };
}

/** Copy link confirms in a toast, so its status stays off screen; the Instagram steps stay in view. */
function noticeFor(outcome: ShareOutcome): ShareNotice | null {
  if (outcome.kind === "copied") return { text: "Link copied.", visible: false };
  if (outcome.kind === "instagram" && outcome.copied) {
    return { text: "Copied. Paste it in your story or post.", visible: true };
  }
  return null;
}

/** A finished Copy link counts toward the admin share rate. */
export function trackOutcome(outcome: ShareOutcome, send: typeof track = track): void {
  if (outcome.kind === "copied") void send({ event: "share_copied" });
}

export interface ShareSheetProps {
  payload: SharePayload;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** One share sheet for every share point: app targets, Copy link, the device menu and the picture. */
export function ShareSheet({ payload, open, onOpenChange }: ShareSheetProps) {
  const { preview, file, load } = useShareImage(payload.image, open);
  const [notice, setNotice] = useState<ShareNotice | null>(null);
  const [fallbackText, setFallbackText] = useState<string | null>(null);
  const [canNativeShare, setCanNativeShare] = useState(false);
  const fallbackRef = useRef<HTMLTextAreaElement>(null);
  const campaign = payload.utm.campaign;

  useEffect(() => setCanNativeShare(typeof navigator.share === "function"), []);
  useEffect(() => {
    if (fallbackText !== null) fallbackRef.current?.select();
  }, [fallbackText]);
  useEffect(() => {
    if (!open) return;
    setNotice(null);
    setFallbackText(null);
    void track({ event: "share_opened", properties: { campaign } });
  }, [open, campaign]);

  const pick = async (target: ShareTarget) => {
    void track({ event: "share_target", properties: { campaign, target: target.id } });
    if (target.kind === "link") return;
    const outcome = await runShareAction(target.id, payload, browserEnv(), { file, load });
    trackOutcome(outcome);
    const next = noticeFor(outcome);
    setNotice(next);
    if (next && !next.visible) toast.success(next.text);
    setFallbackText(
      outcome.kind === "copy_failed" || (outcome.kind === "instagram" && !outcome.copied)
        ? outcome.text
        : null,
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "max-h-[92dvh] gap-4 overflow-y-auto border-3 border-border bg-card p-5 sm:max-w-md",
          "max-sm:top-auto max-sm:bottom-0 max-sm:max-w-full max-sm:translate-y-0 max-sm:rounded-b-none max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))]",
        )}
      >
        <ShareSheetBody
          payload={payload}
          preview={preview}
          canNativeShare={canNativeShare}
          notice={notice}
          fallbackText={fallbackText}
          onPick={(target) => void pick(target)}
          fallbackRef={fallbackRef}
        />
      </DialogContent>
    </Dialog>
  );
}
