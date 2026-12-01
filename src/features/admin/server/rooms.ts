import { routeContract } from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { limits } from "~/server/api/rate-limit";
import { adminProcedure } from "~/server/api/trpc";
import { recordAudit } from "~/server/auth/audit";
import { logError } from "~/server/log";
import { type WorkerClient, WorkerUnavailableError, workerClient } from "~/server/worker-client";

const consoleRoute = adminProcedure.use(limits.admin);

const unavailable = (message: string) => new TRPCError({ code: "INTERNAL_SERVER_ERROR", message });

/** Builds the admin room routes over the shared Worker client (injectable for tests). */
export function createRoomRoutes(client: WorkerClient = workerClient) {
  return {
    list: consoleRoute.output(routeContract["admin.rooms.list"].output).query(async () => {
      try {
        return await client.lobbyCards();
      } catch (error) {
        if (error instanceof WorkerUnavailableError) {
          throw unavailable("The rooms Worker did not answer in time");
        }
        throw error;
      }
    }),

    get: consoleRoute
      .input(routeContract["admin.rooms.get"].input)
      .output(routeContract["admin.rooms.get"].output)
      .query(async ({ input }) => {
        try {
          const view = await client.roomView(input.code);
          if (!view) {
            throw new TRPCError({ code: "NOT_FOUND", message: `Room ${input.code} was not found` });
          }
          return view;
        } catch (error) {
          if (error instanceof WorkerUnavailableError) {
            throw unavailable("The rooms Worker did not answer in time");
          }
          throw error;
        }
      }),

    close: consoleRoute
      .input(routeContract["admin.rooms.close"].input)
      .output(routeContract["admin.rooms.close"].output)
      .mutation(async ({ ctx, input }) => {
        try {
          const answer = await client.closeRoom(input.code);
          await recordAudit(ctx.db, {
            actorId: ctx.ownerId,
            actorRole: ctx.adminRole,
            action: "room.close",
            targetType: "room",
            targetId: input.code,
            detail: {
              reason: input.reason,
              workerStatus: answer.status,
              workerAnswer: answer.body,
            },
            result: answer.ok ? "ok" : "error",
            requestId: ctx.requestId,
          });
          if (answer.status === 404) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: `Room ${input.code} is already gone`,
            });
          }
          if (!answer.ok) {
            throw unavailable(`Room close failed with status ${answer.status}`);
          }
          return { ok: true as const };
        } catch (error) {
          if (error instanceof TRPCError) throw error;
          const message = error instanceof Error ? error.message : String(error);
          await recordAudit(ctx.db, {
            actorId: ctx.ownerId,
            actorRole: ctx.adminRole,
            action: "room.close",
            targetType: "room",
            targetId: input.code,
            detail: { reason: input.reason, error: message },
            result: "error",
            requestId: ctx.requestId,
          });
          logError({ requestId: ctx.requestId, event: "admin.room_close_failed", error: message });
          throw unavailable("The rooms Worker did not answer in time");
        }
      }),

    kick: consoleRoute
      .input(routeContract["admin.rooms.kick"].input)
      .output(routeContract["admin.rooms.kick"].output)
      .mutation(async ({ ctx, input }) => {
        try {
          const answer = await client.kickPlayer(input.code, input.userId);
          await recordAudit(ctx.db, {
            actorId: ctx.ownerId,
            actorRole: ctx.adminRole,
            action: "room.kick",
            targetType: "room",
            targetId: input.code,
            detail: {
              userId: input.userId,
              reason: input.reason,
              workerStatus: answer.status,
              workerAnswer: answer.body,
            },
            result: answer.ok ? "ok" : "error",
            requestId: ctx.requestId,
          });
          if (answer.status === 404) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: `Room ${input.code} is already gone`,
            });
          }
          if (!answer.ok) {
            throw unavailable(`Player kick failed with status ${answer.status}`);
          }
          return { ok: true as const };
        } catch (error) {
          if (error instanceof TRPCError) throw error;
          const message = error instanceof Error ? error.message : String(error);
          await recordAudit(ctx.db, {
            actorId: ctx.ownerId,
            actorRole: ctx.adminRole,
            action: "room.kick",
            targetType: "room",
            targetId: input.code,
            detail: { userId: input.userId, reason: input.reason, error: message },
            result: "error",
            requestId: ctx.requestId,
          });
          logError({ requestId: ctx.requestId, event: "admin.room_kick_failed", error: message });
          throw unavailable("The rooms Worker did not answer in time");
        }
      }),
  };
}

export const roomRoutes = createRoomRoutes();
