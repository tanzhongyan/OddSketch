import { cn } from "~/shared/lib/utils";
import type { Cosmetic, CosmeticKind } from "../ports";

export interface Look {
  character: string;
  tool: string;
  pen: string;
  frame: string;
}

/** Picture paths and a spoken description for one look. */
export function sceneOf(items: Record<CosmeticKind, Cosmetic | null>): {
  look: Look;
  label: string;
} {
  const src = (kind: CosmeticKind) => items[kind]?.image ?? "";
  const name = (kind: CosmeticKind) => items[kind]?.name ?? "nothing";
  return {
    look: { character: src("character"), tool: src("tool"), pen: src("pen"), frame: src("frame") },
    label: `${name("character")} holding ${name("tool")}, with ${name("pen")} pen and ${name("frame")} frame`,
  };
}

/** The equipped character inside the equipped frame, drawn in a 64 unit box. */
function Portrait({ look, x, y, size }: { look: Look; x: number; y: number; size: number }) {
  // No scale() here: Safari rasterises a small <image> at its local size before the
  // parent scale, so the picture looks blurry. Each box is given in final units.
  const k = size / 64;
  return (
    <>
      <rect x={x + 9 * k} y={y + 9 * k} width={46 * k} height={46 * k} className="fill-chip" />
      {look.character ? (
        <image href={look.character} x={x + 12 * k} y={y + 16 * k} width={42 * k} height={42 * k} />
      ) : null}
      {look.frame ? <image href={look.frame} x={x} y={y} width={size} height={size} /> : null}
    </>
  );
}

/** The shop preview: the character on a hill holding the tool, with the pen swatch and the framed portrait. */
export function TryOnScene({
  look,
  label,
  className,
}: {
  look: Look;
  label: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 240 180"
      role="img"
      aria-label={label}
      className={cn(
        "block aspect-[4/3] w-full rounded-lg border-3 border-border bg-sky-scene",
        className,
      )}
    >
      <rect width="240" height="180" className="fill-sky-scene" />
      <path
        d="M0 140q60-16 120 0t120 0V180H0z"
        strokeWidth="3"
        className="fill-stratum-1 stroke-border"
      />
      <path d="M0 154q60-14 120 0t120 0V180H0z" className="fill-stratum-2" />
      {look.character ? (
        <image href={look.character} x="14" y="30" width="112" height="112" />
      ) : null}
      {look.tool ? (
        <image
          href={look.tool}
          x="100"
          y="38"
          width="100"
          height="100"
          transform="rotate(18 150 88)"
        />
      ) : null}
      <g transform="translate(170 6)">
        <Portrait look={look} x={0} y={0} size={62} />
      </g>
      <g transform="translate(8 6)">
        <rect width="60" height="30" rx="6" strokeWidth="2.2" className="fill-card stroke-border" />
        {look.pen ? <image href={look.pen} x="2" y="-18" width="56" height="56" /> : null}
      </g>
    </svg>
  );
}

/** The profile avatar: the framed character on a hill with the tool leaning on the frame. */
export function ProfilePortrait({
  look,
  label,
  className,
}: {
  look: Look;
  label: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 300 300" role="img" aria-label={label} className={cn("block", className)}>
      <rect
        x="6"
        y="6"
        width="288"
        height="288"
        rx="14"
        strokeWidth="3"
        className="fill-sky-scene stroke-border"
      />
      <path
        d="M6 230q72-24 144 0t144 0V280q0 14-14 14H20q-14 0-14-14z"
        strokeWidth="3"
        className="fill-stratum-1 stroke-border"
      />
      <Portrait look={look} x={30} y={14} size={240} />
      {look.tool ? (
        <image
          href={look.tool}
          x="150"
          y="130"
          width="130"
          height="130"
          transform="rotate(18 215 195)"
        />
      ) : null}
    </svg>
  );
}
