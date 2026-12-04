import { oklchToSrgb, type TokenName, tokens } from "@repo/shared/tokens";
import { ImageResponse } from "next/og";
import { site } from "~/shared/config/site";
import { routeOf, type SeoRoutePath } from "./routes";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

type Accent = "daily" | "multiplayer" | "draw";

interface OgInput {
  title: string;
  subtitle?: string;
  /** Mode colour for the underline and corner tape; brand yellow when left out. */
  accent?: Accent;
}

/** A light-theme token as `rgb()`, since the image renderer has no `oklch()`. */
function rgb(name: TokenName): string {
  const { r, g, b } = oklchToSrgb(tokens[name].light);
  const channel = (v: number) => Math.round(v * 255);
  return `rgb(${channel(r)}, ${channel(g)}, ${channel(b)})`;
}

const FONT_CSS =
  "https://fonts.googleapis.com/css2?family=Caveat+Brush&family=Shantell+Sans:wght@500;700&family=Pixelify+Sans:wght@500";

type Font = { name: string; data: ArrayBuffer; weight: 400 | 500 | 700; style: "normal" };

/** Fetches the three brand fonts as TrueType once per server; falls back to the default font. */
async function fetchFonts(): Promise<Font[]> {
  const css = await fetch(FONT_CSS, { signal: AbortSignal.timeout(5000) }).then((r) => r.text());
  const faces = [
    ...css.matchAll(/font-family: '([^']+)';[^}]*?font-weight: (\d+);[^}]*?url\(([^)]+)\)/g),
  ];
  return Promise.all(
    faces.map(async ([, name = "", weight, url = ""]) => ({
      name,
      data: await fetch(url, { signal: AbortSignal.timeout(5000) }).then((r) => r.arrayBuffer()),
      weight: Number(weight) as Font["weight"],
      style: "normal" as const,
    })),
  );
}

let fonts: Promise<Font[]> | null = null;
function brandFonts(): Promise<Font[]> {
  fonts ??= fetchFonts().catch(() => {
    fonts = null;
    return [];
  });
  return fonts;
}

const accentToken: Record<Accent, TokenName> = {
  daily: "mode-daily",
  multiplayer: "mode-multiplayer",
  draw: "mode-draw",
};

/** The guess bubble's word, from the examples in the game design. */
const accentGuess: Record<Accent, string> = {
  daily: "tractor",
  multiplayer: "bicycle",
  draw: "pizza",
};

const RULE_GAP = 52;

/** The share card: a notebook page with the logo tape, the route title and a subtitle. */
async function ogImage({ title, subtitle, accent }: OgInput): Promise<ImageResponse> {
  const ink = rgb("foreground");
  const highlight = rgb(accent ? accentToken[accent] : "primary");
  const guess = accent ? accentGuess[accent] : "pumpkin";
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        background: rgb("background"),
        color: ink,
        fontFamily: "Shantell Sans",
      }}
    >
      {Array.from({ length: Math.floor(size.height / RULE_GAP) }, (_, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed decorative rules
          key={i}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: RULE_GAP * (i + 1),
            height: 2,
            background: rgb("paper-line"),
          }}
        />
      ))}
      <div
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 112,
          width: 3,
          background: rgb("paper-margin"),
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 60,
          right: 84,
          display: "flex",
          flexDirection: "column",
          padding: "14px 26px 18px",
          background: rgb("card"),
          border: `4px solid ${ink}`,
          borderRadius: "22px 30px 26px 8px",
          boxShadow: `6px 6px 0 ${rgb("shadow")}`,
          transform: "rotate(3deg)",
        }}
      >
        <div style={{ fontSize: 26, fontWeight: 500, color: rgb("muted-foreground") }}>
          Ghost says:
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            fontFamily: "Pixelify Sans",
            fontSize: 46,
            lineHeight: 1.1,
          }}
        >
          <div
            style={{
              width: 22,
              height: 22,
              borderRadius: 11,
              background: highlight,
              border: `3px solid ${ink}`,
            }}
          />
          {guess}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 88px 56px 160px",
          width: "100%",
        }}
      >
        <div style={{ display: "flex" }}>
          <div
            style={{
              display: "flex",
              padding: "2px 26px 8px",
              fontFamily: "Caveat Brush",
              fontSize: 60,
              lineHeight: 1,
              background: rgb("primary"),
              border: `4px solid ${ink}`,
              borderRadius: "10px 22px 12px 18px",
              boxShadow: `6px 6px 0 ${rgb("shadow")}`,
              transform: "rotate(-2deg)",
            }}
          >
            {site.name}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              fontFamily: "Caveat Brush",
              fontSize: title.length > 24 ? 96 : 124,
              lineHeight: 1,
              maxWidth: 940,
            }}
          >
            {title}
          </div>
          <div
            style={{
              marginTop: 10,
              width: 260,
              height: 16,
              background: highlight,
              border: `3px solid ${ink}`,
              borderRadius: "8px 14px 6px 12px",
              transform: "rotate(-1deg)",
            }}
          />
          {subtitle ? (
            <div
              style={{
                marginTop: 28,
                fontSize: 38,
                fontWeight: 500,
                lineHeight: 1.25,
                maxWidth: 960,
                textWrap: "balance",
                color: rgb("muted-foreground"),
              }}
            >
              {subtitle}
            </div>
          ) : null}
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: 30,
            fontWeight: 700,
          }}
        >
          <div style={{ color: rgb("brand-purple-ink") }}>{site.host}</div>
          <div style={{ display: "flex", gap: 14 }}>
            {(["mode-daily", "mode-multiplayer", "mode-draw"] as const).map((token) => (
              <div
                key={token}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  background: rgb(token),
                  border: `3px solid ${ink}`,
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>,
    { ...size, fonts: await brandFonts() },
  );
}

/** Alt text for a route's share card. */
export function ogAlt(path: SeoRoutePath): string {
  const route = routeOf(path);
  return `${route.ogTitle ?? route.title} · ${site.name}`;
}

/** The share card for a registered route. */
export function ogImageFor(path: SeoRoutePath): Promise<ImageResponse> {
  const route = routeOf(path);
  return ogImage({
    title: route.ogTitle ?? route.title,
    subtitle: route.ogSubtitle,
    accent: route.ogAccent,
  });
}
