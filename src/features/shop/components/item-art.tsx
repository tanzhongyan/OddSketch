import { cn } from "~/shared/lib/utils";
import type { Cosmetic } from "../ports";

/** The starter character drawn inside a frame so a frame on its own still reads as a frame. */
const FRAME_SITTER = "/cosmetics/blobby.svg";

/** The cosmetic picture. The alt text is the item name; pass `alt=""` when a label sits beside it. */
export function ItemArt({
  src,
  name,
  alt = name,
  className,
}: {
  src: string;
  name: string;
  alt?: string;
  className?: string;
}) {
  return (
    // biome-ignore lint/performance/noImgElement: fixed vector art served from /public
    <img
      src={src}
      alt={alt}
      width={96}
      height={96}
      loading="lazy"
      className={cn("size-24 object-contain", className)}
    />
  );
}

/**
 * The art of one item on its own square: a frame is drawn around the starter ghost, every other
 * kind is drawn on its own.
 */
export function ItemThumb({
  item,
  alt = item.name,
  className,
}: {
  item: Pick<Cosmetic, "kind" | "image" | "name">;
  alt?: string;
  className?: string;
}) {
  if (item.kind !== "frame") {
    return <ItemArt src={item.image} name={item.name} alt={alt} className={className} />;
  }
  return (
    <span
      className={cn("relative inline-grid aspect-square size-24 place-items-center", className)}
    >
      <span aria-hidden="true" className="absolute inset-[14%] bg-chip" />
      <ItemArt
        src={FRAME_SITTER}
        name=""
        alt=""
        className="absolute top-[25%] left-[22%] size-[56%]"
      />
      <ItemArt src={item.image} name={item.name} alt={alt} className="relative size-full" />
    </span>
  );
}
