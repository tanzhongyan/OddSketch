import { ROOM_THEMES, type RoomSettings, routeContract } from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { appError } from "~/server/api/app-error";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { rooms } from "~/server/db/schema";
import { releaseExpiredRoomCode } from "~/server/retention";
import { type WorkerClient, WorkerUnavailableError, workerClient } from "~/server/worker-client";
import { pickFreeCode } from "./code";

const CODE_TRIES = 5;

export function createRoomsRouter(deps?: { random?: () => number; worker?: WorkerClient }) {
  const worker = deps?.worker ?? workerClient;
  return createTRPCRouter({
    create: protectedProcedure
      .use(limits.roomCreate)
      .input(routeContract["rooms.create"].input)
      .output(routeContract["rooms.create"].output)
      .mutation(async ({ ctx, input }) => {
        const { settings } = input;
        const known = new Set(ROOM_THEMES.map((theme) => theme.id));
        if (!settings.categoryPool.every((id) => known.has(id))) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Theme not found" });
        }

        const code = await pickFreeCode(
          async (candidate) => {
            const inserted = await ctx.db.transaction(async (tx) => {
              const now = new Date();
              await releaseExpiredRoomCode(tx, candidate, now);
              const [row] = await tx
                .insert(rooms)
                .values({
                  code: candidate,
                  hostId: ctx.session.id,
                  settings,
                  visibility: settings.visibility,
                  lastActivityAt: now,
                })
                .onConflictDoNothing()
                .returning({ code: rooms.code });
              return row !== undefined;
            });
            if (!inserted) return false;
            const drop = () => ctx.db.delete(rooms).where(eq(rooms.code, candidate));
            const init = await initOnWorker(worker, candidate, ctx.session.id, settings).catch(
              async (error: unknown) => {
                await drop();
                throw error;
              },
            );
            if (init === "ok") return true;
            await drop();
            if (init === "public_rooms_full") {
              throw appError("public_rooms_full");
            }
            return false;
          },
          deps?.random ?? Math.random,
          CODE_TRIES,
        );

        if (!code) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to generate unique room code",
          });
        }

        return { code };
      }),

    lookup: protectedProcedure
      .use(limits.roomJoin)
      .input(routeContract["rooms.lookup"].input)
      .output(routeContract["rooms.lookup"].output)
      .query(async ({ ctx, input }) => {
        const [room] = await ctx.db.select().from(rooms).where(eq(rooms.code, input.code));
        if (!room) throw appError("room_not_found", "Room not found or expired");

        // The Worker is the source of truth for a live room; a live lookup extends the row's life.
        const view = await viewOnWorker(worker, input.code);
        if (!view) {
          throw appError("room_not_found", "Room not found or expired");
        }
        await ctx.db
          .update(rooms)
          .set({ lastActivityAt: new Date() })
          .where(eq(rooms.code, input.code));

        return {
          code: view.code,
          visibility: view.settings.visibility,
          phase: view.phase,
          players: view.players.length,
          maxPlayers: view.settings.maxPlayers,
        };
      }),
  });
}

/** Starts the Room object for `code` with the host and settings only; no class data travels. */
async function initOnWorker(
  worker: WorkerClient,
  code: string,
  hostId: string,
  settings: RoomSettings,
): Promise<"ok" | "room_exists" | "public_rooms_full"> {
  try {
    const result = await worker.initRoom(code, { hostId, settings });
    return result.ok ? "ok" : result.reason;
  } catch (error) {
    if (error instanceof WorkerUnavailableError) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Rooms are unavailable",
        cause: error,
      });
    }
    throw error;
  }
}

async function viewOnWorker(worker: WorkerClient, code: string) {
  try {
    return await worker.roomView(code);
  } catch (error) {
    if (error instanceof WorkerUnavailableError) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Rooms are unavailable",
        cause: error,
      });
    }
    throw error;
  }
}

export const roomsRouter = createRoomsRouter();
