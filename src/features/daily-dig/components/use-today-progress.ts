"use client";

import { useEffect, useState } from "react";
import { layerById } from "../layers";
import { createFixtureRunPort } from "../run/fixture-port";
import { TIERS } from "../run/model";
import { browserStore } from "../run/pending-queue";

export interface TodayProgress {
  /** Tier (1 to 6) of each finished round, or null for a failed round. */
  results: (number | null)[];
  depthM: number;
  layer: string | null;
}

const EMPTY_PROGRESS: TodayProgress = { results: [], depthM: 0, layer: null };

/** Reads today's Daily Dig progress for the home page dig tag. */
export function useTodayProgress(): TodayProgress {
  const [progress, setProgress] = useState<TodayProgress>(EMPTY_PROGRESS);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      const port = createFixtureRunPort({ store: browserStore() });
      void port.today().then((today) => {
        if (cancelled) return;
        const results = today.rounds.map((r) => {
          if (!r.tier) return null;
          const idx = TIERS.indexOf(r.tier);
          return idx >= 0 ? idx + 1 : null;
        });
        const last = today.rounds.at(-1);
        setProgress({
          results,
          depthM: last?.totalMetres ?? 0,
          layer: last ? layerById(last.layer).name : null,
        });
      });
    };

    load();
    window.addEventListener("storage", load);
    window.addEventListener("focus", load);
    return () => {
      cancelled = true;
      window.removeEventListener("storage", load);
      window.removeEventListener("focus", load);
    };
  }, []);

  return progress;
}
