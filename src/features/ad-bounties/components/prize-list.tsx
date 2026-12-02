import { Award, Sparkles } from "lucide-react";
import { CATALOGUE_SEED } from "~/features/cosmetics";
import { cn } from "~/shared/lib/utils";
import { formatPrizes, type PrizeCatalogueEntry } from "../lib/client-rules";
import type { RequestPrizes } from "../types";

export interface PrizeListProps {
  prizes: RequestPrizes;
  catalogue?: readonly PrizeCatalogueEntry[];
  className?: string;
}

/**
 * Plain-text prize list for a Request: entry points for every approved drawing, followed by the
 * top cosmetic places and any bonus points. Names points as points and cosmetics from the catalogue.
 */
export function PrizeList({ prizes, catalogue = CATALOGUE_SEED, className }: PrizeListProps) {
  const lines = formatPrizes(prizes, catalogue);
  const hasEntry = prizes.entryPoints > 0;
  return (
    <ul
      aria-label="Prizes"
      className={cn("m-0 flex list-none flex-col gap-1 p-0 text-sm text-foreground", className)}
    >
      {lines.map((line, index) => {
        const isEntry = hasEntry && index === 0;
        const colonIndex = line.indexOf(":");
        const prefix = !isEntry && colonIndex > 0 ? line.slice(0, colonIndex + 1) : null;
        const rest = prefix ? line.slice(colonIndex + 1) : line;
        return (
          <li key={line} className="flex items-start gap-1.5 leading-snug">
            {isEntry ? (
              <Sparkles
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-pumpkin-ink"
                strokeWidth={2.2}
              />
            ) : (
              <Award
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-brand-purple-ink"
                strokeWidth={2.2}
              />
            )}
            <span>
              {prefix ? <strong className="font-bold">{prefix}</strong> : null}
              {rest}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
