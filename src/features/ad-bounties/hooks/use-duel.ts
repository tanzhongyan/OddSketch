"use client";

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { appendSkipKey } from "../lib/client-rules";
import { requestErrorCopy } from "../lib/error-copy";
import { pairKey } from "../lib/pairing";
import { castFailure, visibleDuelError } from "../lib/requests-port";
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
  const submittedRoundRef = useRef<number | null>(null);
  // The server stopped the voter at the vote cap, or replaced a pair it no longer vouches for.
  const [capReached, setCapReached] = useState(false);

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
      const failure = error ? castFailure(error) : null;
      if (failure === "cap") {
        cast.reset();
        setCapReached(true);
        return;
      }
      if (failure === "pair") {
        cast.reset();
        submittedRoundRef.current = null;
        toast(requestErrorCopy(error));
        setRound((n) => n + 1);
        return;
      }
      if (!error || failure === "duplicate") {
        if (error) {
          cast.reset();
        } else {
          setVoted((n) => n + 1);
        }
        setSkipKeys((keys) => appendSkipKey(keys, pairKey(input.winnerId, input.loserId)));
        setRound((n) => n + 1);
      } else {
        submittedRoundRef.current = null;
      }
    },
  });

  const duel = query.data;
  const current = duel && !duel.done ? duel : undefined;
  const busy = cast.isPending || query.isFetching;

  return {
    duel,
    isLoading: query.isLoading,
    error: visibleDuelError(query.error, cast.error),
    voted,
    capReached,
    isCasting: busy,
    pick(winnerId: string) {
      if (!current || busy || submittedRoundRef.current === round) return;
      submittedRoundRef.current = round;
      const loserId = winnerId === current.left.adId ? current.right.adId : current.left.adId;
      cast.mutate({ winnerId, loserId });
    },
    skip() {
      if (!current || busy || submittedRoundRef.current === round) return;
      submittedRoundRef.current = round;
      setSkipKeys((keys) => appendSkipKey(keys, pairKey(current.left.adId, current.right.adId)));
      setRound((n) => n + 1);
    },
    /** Moves on after a drawing was reported, without a vote. */
    next() {
      submittedRoundRef.current = null;
      setRound((n) => n + 1);
    },
    refetch: () => {
      submittedRoundRef.current = null;
      cast.reset();
      void query.refetch();
    },
  };
}
