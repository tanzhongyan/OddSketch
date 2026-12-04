import type { Meta, StoryObj } from "@storybook/react";
import { useEffect } from "react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import type { SharePayload } from "./payload";
import { useShareSheet } from "./use-share-sheet";

async function samplePicture(): Promise<File | null> {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const css = getComputedStyle(document.documentElement);
  ctx.fillStyle = css.getPropertyValue("--background");
  ctx.fillRect(0, 0, 1080, 1350);
  ctx.fillStyle = css.getPropertyValue("--foreground");
  ctx.font = "96px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Sample card", 540, 675);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  return blob ? new File([blob], "sample-card.png", { type: "image/png" }) : null;
}

const linkOnly: SharePayload = {
  title: "Invite friends",
  text: "Join my OddSketch room ABCD",
  url: "/rooms/ABCD",
  utm: { campaign: "room_invite" },
};

const withImage: SharePayload = {
  title: "Share your dig",
  text: "Daily Dig #14 · 187 m · 🟫🟫⬜🟦🟨🟫⬜",
  url: "/daily",
  image: samplePicture,
  utm: { campaign: "daily_result" },
};

/** An opener button and the sheet, open on load, so Escape and focus return can be tried. */
function Demo({ payload }: { payload: SharePayload }) {
  const { open, sheet } = useShareSheet(payload);
  useEffect(() => open(), [open]);
  return (
    <div className="min-h-[80dvh]">
      <CrayonButton tone="daily" onClick={open}>
        Share
      </CrayonButton>
      {sheet}
    </div>
  );
}

const meta: Meta<typeof Demo> = {
  title: "Shared/ShareSheet",
  component: Demo,
};

export default meta;
type Story = StoryObj<typeof Demo>;

export const LinkOnly: Story = { args: { payload: linkOnly } };
export const LinkOnlyDark: Story = { args: { payload: linkOnly }, globals: { theme: "dark" } };
export const WithImage: Story = { args: { payload: withImage } };
export const WithImageDark: Story = { args: { payload: withImage }, globals: { theme: "dark" } };
