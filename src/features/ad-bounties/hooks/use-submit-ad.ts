"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Drawing } from "~/features/canvas-engine";
import type { SubmitAdResult } from "../types";
import { useRequestsPort } from "./use-requests-port";

/** Sends one drawing for a Request, then refreshes the billboard. */
export function useSubmitAd() {
  const port = useRequestsPort();
  const queryClient = useQueryClient();
  return useMutation<SubmitAdResult, Error, { campaignId: string; strokes: Drawing }>({
    mutationFn: (input) => port.submit(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["requests", "billboard"] }),
  });
}
