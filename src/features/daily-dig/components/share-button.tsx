"use client";

import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { buttonVariants } from "~/shared/components/ui/button";
import { Textarea } from "~/shared/components/ui/textarea";
import { cn } from "~/shared/lib/utils";
import type { RunSummary } from "../run/model";
import { buildRunShareText, toShareRounds } from "../run/view";
import { buildCard, paintShareCard } from "./share-card";

export interface ShareButtonProps {
  summary: Pick<RunSummary, "dayNumber" | "date" | "rounds">;
  accountName?: string;
  className?: string;
}

interface Image {
  url: string;
  file: File;
  canShare: boolean;
}

const FILE_NAME = "oddsketch-daily-dig.png";

async function renderImage(card: ReturnType<typeof buildCard>): Promise<Image | null> {
  const canvas = document.createElement("canvas");
  paintShareCard(card, canvas);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) return null;
  const file = new File([blob], FILE_NAME, { type: "image/png" });
  return {
    url: URL.createObjectURL(blob),
    file,
    canShare: typeof navigator.canShare === "function" && navigator.canShare({ files: [file] }),
  };
}

/** Copies the one-line result and offers the 1080 by 1350 card. No server call, no label (R11.3, R11.8). */
export function ShareButton({ summary, accountName, className }: ShareButtonProps) {
  const { resolvedTheme } = useTheme();
  const [fallbackText, setFallbackText] = useState<string | null>(null);
  const [image, setImage] = useState<Image | null>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (fallbackText !== null) boxRef.current?.select();
  }, [fallbackText]);
  useEffect(() => () => (image ? URL.revokeObjectURL(image.url) : undefined), [image]);

  const share = async () => {
    const rounds = toShareRounds(summary.rounds);
    const text = buildRunShareText({ dayNumber: summary.dayNumber, rounds });
    try {
      await navigator.clipboard.writeText(text);
      setFallbackText(null);
      toast.success("Copied. Paste it into your group chat.");
    } catch {
      setFallbackText(text);
    }
    const card = buildCard(summary, {
      variant: resolvedTheme === "dark" ? "dark" : "light",
      accountName,
    });
    setImage(await renderImage(card));
  };

  return (
    <div className={cn("flex flex-col items-start gap-3", className)}>
      <CrayonButton tone="daily" size="lg" onClick={share}>
        Share your dig
      </CrayonButton>
      {fallbackText !== null ? (
        <div className="flex w-full max-w-md flex-col gap-1">
          <label htmlFor="share-text" className="text-sm text-muted-foreground">
            Copy this text and paste it where you like.
          </label>
          <Textarea id="share-text" ref={boxRef} readOnly rows={2} value={fallbackText} />
        </div>
      ) : null}
      {image ? (
        image.canShare ? (
          <CrayonButton
            tone="primary"
            onClick={() => navigator.share({ files: [image.file] }).catch(() => undefined)}
          >
            Share image
          </CrayonButton>
        ) : (
          <a
            href={image.url}
            download={FILE_NAME}
            className={cn(buttonVariants({ variant: "outline" }), "min-h-11 text-base")}
          >
            Save image
          </a>
        )
      ) : null}
    </div>
  );
}
