"use client";

import type { RoomSettings } from "@repo/shared/contract";
import { useCallback, useState } from "react";
import { RoomRateLimitedError } from "../realtime/room-directory";
import { browserRoomDirectory } from "./browser-channels";

export type CreateRoomState =
  | { status: "idle" }
  | { status: "pending" }
  | { status: "error"; message: string; retryAfterSeconds: number | null };

/** Creates a room and resolves with its code. A rate limit carries the time to wait. */
export function useCreateRoom(): {
  state: CreateRoomState;
  create(settings: RoomSettings): Promise<string | null>;
} {
  const [state, setState] = useState<CreateRoomState>({ status: "idle" });
  const create = useCallback(async (settings: RoomSettings) => {
    const directory = browserRoomDirectory();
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
      setState({
        status: "error",
        message: error instanceof Error ? error.message : "The room could not be created.",
        retryAfterSeconds: error instanceof RoomRateLimitedError ? error.retryAfterSeconds : null,
      });
      return null;
    }
  }, []);
  return { state, create };
}
