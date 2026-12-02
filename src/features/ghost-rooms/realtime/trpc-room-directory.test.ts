import { describe, expect, it } from "vitest";
import { PublicRoomsFullError, RoomRateLimitedError } from "./room-directory";
import { createTrpcRoomDirectory } from "./trpc-room-directory";

const settings = {} as never;

const failing = (data: Record<string, unknown>) =>
  createTrpcRoomDirectory({
    rooms: {
      create: {
        mutate: () => Promise.reject(Object.assign(new Error("refused"), { data })),
      },
    },
  });

describe("createTrpcRoomDirectory", () => {
  it("calls rooms.create with the settings and returns the code", async () => {
    const calls: unknown[] = [];
    const directory = createTrpcRoomDirectory({
      rooms: {
        create: {
          mutate: async (input) => {
            calls.push(input);
            return { code: "ABCD" };
          },
        },
      },
    });
    expect(await directory.create(settings)).toEqual({ code: "ABCD" });
    expect(calls).toEqual([{ settings }]);
  });

  it("maps public_rooms_full to PublicRoomsFullError", async () => {
    await expect(failing({ appCode: "public_rooms_full" }).create(settings)).rejects.toBeInstanceOf(
      PublicRoomsFullError,
    );
  });

  it("maps TOO_MANY_REQUESTS to RoomRateLimitedError with the retry time", async () => {
    const error = await failing({ code: "TOO_MANY_REQUESTS", retryAfterSeconds: 42 })
      .create(settings)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RoomRateLimitedError);
    expect((error as RoomRateLimitedError).retryAfterSeconds).toBe(42);
  });

  it("falls back to 60 seconds when the retry time is missing", async () => {
    const error = await failing({ code: "TOO_MANY_REQUESTS", retryAfterSeconds: null })
      .create(settings)
      .catch((e: unknown) => e);
    expect((error as RoomRateLimitedError).retryAfterSeconds).toBe(60);
  });

  it("passes any other failure on as a plain error", async () => {
    await expect(failing({ code: "INTERNAL_SERVER_ERROR" }).create(settings)).rejects.toThrow(
      "The room could not be created.",
    );
  });
});
