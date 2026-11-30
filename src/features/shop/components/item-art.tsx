import { cn } from "~/shared/lib/utils";

/** The cosmetic picture. The alt text is the item name. */
export function ItemArt({
  src,
  name,
  className,
}: {
  src: string;
  name: string;
  className?: string;
}) {
  return (
    // biome-ignore lint/performance/noImgElement: fixed 96 px art served from /public
    <img
      src={src}
      alt={name}
      width={96}
      height={96}
      loading="lazy"
      className={cn("size-24 object-contain [image-rendering:pixelated]", className)}
    />
  );
}
