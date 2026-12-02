"use client";

import type { RoomSettings } from "@repo/shared/contract";
import { useCallback, useState } from "react";
import { useTRPCClient } from "~/trpc/react";
import { PublicRoomsFullError, RoomRateLimitedError } from "../realtime/room-directory";
import { browserRoomDirectory } from "./browser-channels";

export type CreateRoomState =
  | { status: "idle" }
  | { status: "pending" }
  | { status: "cap_reached" }
  | { status: "error"; message: string; retryAfterSeconds: number | null };

/** Creates a room and resolves with its code. Surfaces rate limits and the public room cap. */
export function useCreateRoom(): {
  state: CreateRoomState;
  create(settings: RoomSettings): Promise<string | null>;
  reset(): void;
} {
  const [state, setState] = useState<CreateRoomState>({ status: "idle" });
  const reset = useCallback(() => setState({ status: "idle" }), []);
  const client = useTRPCClient();
  const create = useCallback(
    async (settings: RoomSettings) => {
      const directory = browserRoomDirectory(client);
      if (!directory) {
        setState({ status: "error", message: "Rooms are not open yet.", retryAfterSeconds: null });
        return null;
      }
      setState({ status: "pending" });
      try {
        const { code } = await directory.create(settings);
        setState({ status: "idle" });
        return code;
      } catch (error) {
        if (error instanceof PublicRoomsFullError) {
          setState({ status: "cap_reached" });
          return null;
        }
        setState({
          status: "error",
          message: error instanceof Error ? error.message : "The room could not be created.",
          retryAfterSeconds: error instanceof RoomRateLimitedError ? error.retryAfterSeconds : null,
        });
        return null;
      }
    },
    [client],
  );
  return { state, create, reset };
}
