import type { TokenName } from "@repo/shared/tokens";
import { ImageResponse } from "next/og";
import type { CSSProperties, ReactNode } from "react";
import { tokenRgb } from "~/shared/brand/colour";
import { iconSvg, svgDataUrl } from "~/shared/brand/icon";
import { site } from "~/shared/config/site";
import { CARD, coreSampleSvg, doodleSvg, type OgScene, sceneSvg } from "./og-art";
import type { OgDoodle } from "./og-doodles";
import { brandFonts } from "./og-fonts";
import { routeOf, type SeoRoutePath } from "./routes";

export const size = CARD;
export const contentType = "image/png";

type Accent = "daily" | "multiplayer" | "draw";

/** Left edge and width of the centred square that survives WhatsApp's square crop. */
const SAFE = { left: (CARD.width - CARD.height) / 2, width: CARD.height } as const;

const accentToken: Record<Accent, TokenName> = {
  daily: "mode-daily",
  multiplayer: "mode-multiplayer",
  draw: "mode-draw",
};

/** The doodle on the side sticker and the Ghost's guess for it. */
const accentDoodle: Record<Accent | "home", OgDoodle> = {
  home: "cat",
  daily: "tractor",
  multiplayer: "snail",
  draw: "pizza",
};

const rgb = (name: TokenName) => tokenRgb(name);

/** A centred column; the image renderer lays out fragments as rows. */
const STACK = { display: "flex", flexDirection: "column", alignItems: "center" } as const;

/** A drawn SVG placed in the card; the image renderer only reads a plain `img`. */
function Art({
  svg,
  width,
  height,
  style,
}: {
  svg: string;
  width: number;
  height: number;
  style?: CSSProperties;
}) {
  // biome-ignore lint/performance/noImgElement: the share card renderer has no next/image
  return <img src={svgDataUrl(svg)} width={width} height={height} alt="" style={style} />;
}

function Logo() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <Art svg={iconSvg()} width={64} height={64} />
      <div style={{ fontFamily: "Caveat Brush", fontSize: 58, lineHeight: 1 }}>{site.name}</div>
    </div>
  );
}

/** The site host on a card plate over the ground. */
function HostPlate() {
  return (
    <div
      style={{
        position: "absolute",
        left: SAFE.left,
        width: SAFE.width,
        top: 556,
        display: "flex",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          display: "flex",
          padding: "4px 22px 6px",
          fontSize: 28,
          fontWeight: 700,
          color: rgb("brand-purple-ink"),
          background: rgb("card"),
          border: `3px solid ${rgb("foreground")}`,
          borderRadius: "14px 18px 12px 16px",
        }}
      >
        {site.host}
      </div>
    </div>
  );
}

/** A doodle sticker and the Ghost's guess for it, beside the safe area on the right. */
function DoodleSide({ doodle, accent }: { doodle: OgDoodle; accent: TokenName }) {
  const ink = rgb("foreground");
  return (
    <div
      style={{
        position: "absolute",
        left: SAFE.left + SAFE.width + 34,
        top: 92,
        width: 220,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
      }}
    >
      <div
        style={{
          display: "flex",
          padding: 14,
          background: rgb("card"),
          border: `4px solid ${ink}`,
          borderRadius: "18px 24px 16px 22px",
          boxShadow: `6px 6px 0 ${rgb("shadow")}`,
          transform: "rotate(4deg)",
        }}
      >
        <Art svg={doodleSvg(doodle)} width={168} height={168} />
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          marginTop: 30,
          padding: "10px 20px 12px",
          background: rgb("card"),
          border: `4px solid ${ink}`,
          borderRadius: "20px 26px 22px 8px",
          boxShadow: `5px 5px 0 ${rgb("shadow")}`,
          transform: "rotate(-3deg)",
        }}
      >
        <div style={{ fontSize: 22, fontWeight: 500, color: rgb("muted-foreground") }}>
          Ghost says:
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            fontFamily: "Pixelify Sans",
            fontSize: 40,
            lineHeight: 1.1,
          }}
        >
          <div
            style={{
              width: 20,
              height: 20,
              borderRadius: 10,
              background: rgb(accent),
              border: `3px solid ${ink}`,
            }}
          />
          {doodle}
        </div>
      </div>
    </div>
  );
}

interface FrameInput {
  scene: OgScene;
  side: ReactNode;
  children: ReactNode;
}

/** Every card: the scene, the logo and the content centred in the safe square, the host below. */
async function frame({ scene, side, children }: FrameInput): Promise<ImageResponse> {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        color: rgb("foreground"),
        fontFamily: "Shantell Sans",
      }}
    >
      <Art
        svg={sceneSvg(scene)}
        width={CARD.width}
        height={CARD.height}
        style={{ position: "absolute", left: 0, top: 0 }}
      />
      {side}
      <div
        style={{
          position: "absolute",
          left: SAFE.left,
          width: SAFE.width,
          top: 34,
          height: 440,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        <Logo />
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            flexGrow: 1,
            width: "100%",
            textAlign: "center",
          }}
        >
          {children}
        </div>
      </div>
      <HostPlate />
    </div>,
    { ...size, fonts: await brandFonts() },
  );
}

function Underline({ accent }: { accent: TokenName }) {
  return (
    <div
      style={{
        marginTop: 8,
        width: 240,
        height: 16,
        background: rgb(accent),
        border: `3px solid ${rgb("foreground")}`,
        borderRadius: "8px 14px 6px 12px",
        transform: "rotate(-1deg)",
      }}
    />
  );
}

function Subtitle({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        marginTop: 22,
        fontSize: 32,
        fontWeight: 500,
        lineHeight: 1.25,
        maxWidth: 600,
        textWrap: "balance",
        color: rgb("muted-foreground"),
      }}
    >
      {children}
    </div>
  );
}

interface OgInput {
  title: string;
  subtitle?: string;
  accent?: Accent;
}

/** The section card: title, mode underline and subtitle, with a doodle sticker on the side. */
function ogImage({ title, subtitle, accent }: OgInput): Promise<ImageResponse> {
  const highlight: TokenName = accent ? accentToken[accent] : "primary";
  return frame({
    scene: "dig",
    side: <DoodleSide doodle={accentDoodle[accent ?? "home"]} accent={highlight} />,
    children: (
      <div style={STACK}>
        <div
          style={{
            fontFamily: "Caveat Brush",
            fontSize: title.length > 18 ? 92 : 112,
            lineHeight: 1,
            maxWidth: 620,
            textWrap: "balance",
            justifyContent: "center",
          }}
        >
          {title}
        </div>
        <Underline accent={highlight} />
        {subtitle ? <Subtitle>{subtitle}</Subtitle> : null}
      </div>
    ),
  });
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

export const ROOM_INVITE_ALT = `Join my Ghost Room · ${site.name}`;

/** The room invite card: the room code on letter tiles. `code` must already be validated. */
export function roomInviteImage(code: string): Promise<ImageResponse> {
  const ink = rgb("foreground");
  return frame({
    scene: "room",
    side: null,
    children: (
      <div style={STACK}>
        <div style={{ fontFamily: "Caveat Brush", fontSize: 86, lineHeight: 1 }}>
          Join my Ghost Room
        </div>
        <div style={{ display: "flex", gap: 16, marginTop: 26 }}>
          {[...code].map((letter, i) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: a code can repeat a letter
              key={i}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 104,
                height: 116,
                fontFamily: "Pixelify Sans",
                fontSize: 80,
                color: rgb("mode-multiplayer-ink"),
                background: rgb("mode-multiplayer"),
                border: `4px solid ${ink}`,
                borderRadius: "14px 18px 12px 16px",
                boxShadow: `6px 6px 0 ${rgb("shadow")}`,
                transform: `rotate(${i % 2 === 0 ? -3 : 2}deg)`,
              }}
            >
              {letter}
            </div>
          ))}
        </div>
        <Subtitle>Draw before the fuse burns out. Keep your hearts to win.</Subtitle>
      </div>
    ),
  });
}

/** What a Daily result card shows: no player name, no drawing, no label. */
export interface DailyResultCard {
  metres: number;
  layerName: string;
  /** 0 for the top layer, 8 for the core. */
  layerIndex: number;
}

const STRATA: readonly TokenName[] = [
  "stratum-1",
  "stratum-2",
  "stratum-3",
  "stratum-4",
  "stratum-5",
  "stratum-6",
  "stratum-7",
  "stratum-8",
  "stratum-9",
];

export function dailyResultAlt(card: DailyResultCard): string {
  return `Daily Dig: dug ${card.metres} m to the ${card.layerName} · ${site.name}`;
}

/** The Daily result card: the depth, the layer reached and a core sample of the nine layers. */
export function dailyResultImage(card: DailyResultCard): Promise<ImageResponse> {
  const ink = rgb("foreground");
  const layer = Math.min(STRATA.length - 1, Math.max(0, Math.trunc(card.layerIndex)));
  return frame({
    scene: "dig",
    side: (
      <Art
        svg={coreSampleSvg(layer, STRATA)}
        width={210}
        height={422}
        style={{ position: "absolute", left: SAFE.left + SAFE.width + 46, top: 44 }}
      />
    ),
    children: (
      <div style={STACK}>
        <div style={{ marginTop: 14, fontFamily: "Caveat Brush", fontSize: 58, lineHeight: 1 }}>
          I dug in the Daily Dig
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            marginTop: 10,
            fontFamily: "Pixelify Sans",
            fontSize: 138,
            lineHeight: 1,
          }}
        >
          {card.metres}
          <span style={{ fontSize: 76, marginLeft: 12 }}>m</span>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            marginTop: 18,
            padding: "6px 22px 8px",
            fontSize: 34,
            fontWeight: 700,
            background: rgb("card"),
            border: `4px solid ${ink}`,
            borderRadius: "14px 20px 12px 18px",
            boxShadow: `5px 5px 0 ${rgb("shadow")}`,
          }}
        >
          <div
            style={{
              width: 30,
              height: 30,
              borderRadius: 8,
              background: rgb(STRATA[layer] ?? "stratum-1"),
              border: `3px solid ${ink}`,
            }}
          />
          {card.layerName}
        </div>
        <Subtitle>How deep can you dig?</Subtitle>
      </div>
    ),
  });
}
