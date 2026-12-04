import { site } from "~/shared/config/site";

/** What a share point hands the sheet. `url` is a site path such as `/daily`; the sheet adds the origin and UTM. */
export interface SharePayload {
  title: string;
  text: string;
  url: string;
  /** Renders the picture on demand. Called only once the sheet opens. */
  image?: () => Promise<File | null>;
  utm: { campaign: string };
}

/** Targets with a public web share URL; the sheet renders them as links that open a new tab. */
export type ShareLinkId = "whatsapp" | "telegram" | "facebook" | "x";
/** Targets that run in the page: clipboard, download or the device share menu. */
export type ShareActionId = "instagram" | "copy" | "more";
export type ShareTargetId = ShareLinkId | ShareActionId;

export type ShareTarget =
  | { id: ShareLinkId; label: string; kind: "link"; href: (payload: SharePayload) => string }
  | { id: ShareActionId; label: string; kind: "action" };

/** Tags `url` with the share source, medium and campaign, replacing any older UTM values. */
export function withUtm(url: string, target: ShareTargetId, campaign: string): string {
  const out = new URL(url);
  out.searchParams.set("utm_source", target);
  out.searchParams.set("utm_medium", "share");
  out.searchParams.set("utm_campaign", campaign);
  return out.href;
}

/** The absolute, tagged link for one target. Throws when `payload.url` leaves the site's origin. */
export function shareUrl(payload: SharePayload, target: ShareTargetId): string {
  const resolved = new URL(payload.url, site.url);
  if (resolved.origin !== new URL(site.url).origin) {
    throw new Error("A share link must stay on the site's own origin");
  }
  return withUtm(resolved.href, target, payload.utm.campaign);
}

/** The text and the tagged link on one line, for targets that take a single message. */
export function shareMessage(payload: SharePayload, target: ShareTargetId): string {
  return `${payload.text} ${shareUrl(payload, target)}`;
}

const enc = encodeURIComponent;

export const shareTargets: readonly ShareTarget[] = [
  {
    id: "whatsapp",
    label: "WhatsApp",
    kind: "link",
    href: (p) => `https://api.whatsapp.com/send?text=${enc(shareMessage(p, "whatsapp"))}`,
  },
  {
    id: "telegram",
    label: "Telegram",
    kind: "link",
    href: (p) => `https://t.me/share/url?url=${enc(shareUrl(p, "telegram"))}&text=${enc(p.text)}`,
  },
  {
    id: "facebook",
    label: "Facebook",
    kind: "link",
    href: (p) => `https://www.facebook.com/sharer/sharer.php?u=${enc(shareUrl(p, "facebook"))}`,
  },
  {
    id: "x",
    label: "X",
    kind: "link",
    href: (p) => `https://x.com/intent/post?text=${enc(p.text)}&url=${enc(shareUrl(p, "x"))}`,
  },
  { id: "instagram", label: "Instagram", kind: "action" },
  { id: "copy", label: "Copy link", kind: "action" },
  { id: "more", label: "More…", kind: "action" },
];
