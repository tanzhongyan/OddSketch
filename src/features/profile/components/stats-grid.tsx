import { StickerCard } from "~/shared/components/crayon/sticker-card";
import type { ProfileStats } from "../view-model";

const TILES: { key: keyof ProfileStats; label: string; unit?: string }[] = [
  { key: "daysPlayed", label: "Days played" },
  { key: "bestDepth", label: "Best depth", unit: "m" },
  { key: "wins", label: "Room wins" },
  { key: "matches", label: "Room matches" },
];

/** Four number tiles. */
export function StatsGrid({ stats }: { stats: ProfileStats }) {
  return (
    <dl className="m-0 grid grid-cols-2 gap-4 min-[700px]:grid-cols-4">
      {TILES.map((tile) => (
        <StickerCard key={tile.key} className="gap-1 py-3">
          <dd className="m-0 font-heading text-4xl leading-none">
            {stats[tile.key].toLocaleString("en")}
            {tile.unit ? <span className="text-xl"> {tile.unit}</span> : null}
          </dd>
          <dt className="text-muted-foreground">{tile.label}</dt>
        </StickerCard>
      ))}
    </dl>
  );
}
