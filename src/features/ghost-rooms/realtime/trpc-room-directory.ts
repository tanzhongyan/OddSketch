import type { RouteInput, RouteOutput } from "@repo/shared/contract";
import { PublicRoomsFullError, type RoomDirectory, RoomRateLimitedError } from "./room-directory";

/** The slice of the tRPC client the directory calls; the client from `useTRPCClient` fits it. */
export interface RoomsClient {
  rooms: {
    create: { mutate(input: RouteInput<"rooms.create">): Promise<RouteOutput<"rooms.create">> };
  };
}

/** The room directory over `rooms.create`; refusals become the errors the create dialog reads. */
export function createTrpcRoomDirectory(client: RoomsClient): RoomDirectory {
  return {
    async create(settings) {
      try {
        const { code } = await client.rooms.create.mutate({ settings });
        return { code };
      } catch (error) {
        const { data } = error as {
          data?: { code?: unknown; appCode?: unknown; retryAfterSeconds?: unknown };
        };
        if (data?.appCode === "public_rooms_full") throw new PublicRoomsFullError();
        if (data?.code === "TOO_MANY_REQUESTS") {
          const retry = Number(data.retryAfterSeconds);
          throw new RoomRateLimitedError(Number.isFinite(retry) && retry > 0 ? retry : 60);
        }
        throw new Error("The room could not be created.");
      }
    },
  };
}
