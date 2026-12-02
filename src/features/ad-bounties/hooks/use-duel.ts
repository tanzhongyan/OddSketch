"use client";

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { appendSkipKey, castOutcome } from "../lib/client-rules";
import { pairKey } from "../lib/pairing";
import { errorCode, isRequestNotOpen } from "../lib/requests-port";
import type { Duel } from "../types";
import { useRequestsPort } from "./use-requests-port";

/**
 * The next pair to judge. Skipping calls no route: it remembers the pair key and asks for another
 * pair. A vote that answers `CONFLICT` (already voted) moves on to the next pair like a success.
 */
export function useDuel(campaignId: string) {
  const port = useRequestsPort();
  const [skipKeys, setSkipKeys] = useState<string[]>([]);
  const [voted, setVoted] = useState(0);
  // Every vote or skip changes the key, so the next pair is fetched fresh.
  const [round, setRound] = useState(0);

  const query = useQuery<Duel>({
    queryKey: ["requests", "duel", campaignId, round],
    queryFn: () => port.duel({ campaignId, skip: skipKeys }),
    placeholderData: keepPreviousData,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  const cast = useMutation<{ ok: true }, Error, { winnerId: string; loserId: string }>({
    mutationFn: (input) => port.cast({ campaignId, ...input }),
    onSettled: (_data, error, input) => {
      if (!isRequestNotOpen(error) && castOutcome(errorCode(error ?? undefined)) === "next") {
        if (!error) setVoted((n) => n + 1);
        setSkipKeys((keys) => appendSkipKey(keys, pairKey(input.winnerId, input.loserId)));
        setRound((n) => n + 1);
      }
    },
  });

  const duel = query.data;
  const current = duel && !duel.done ? duel : undefined;
  const busy = cast.isPending || query.isFetching;

  return {
    duel,
    isLoading: query.isLoading,
    error: query.error ?? cast.error,
    voted,
    isCasting: busy,
    pick(winnerId: string) {
      if (!current || busy) return;
      const loserId = winnerId === current.left.adId ? current.right.adId : current.left.adId;
      cast.mutate({ winnerId, loserId });
    },
    skip() {
      if (!current || busy) return;
      setSkipKeys((keys) => appendSkipKey(keys, pairKey(current.left.adId, current.right.adId)));
      setRound((n) => n + 1);
    },
    /** Moves on after a drawing was reported, without a vote. */
    next() {
      setRound((n) => n + 1);
    },
    refetch: () => void query.refetch(),
  };
}
