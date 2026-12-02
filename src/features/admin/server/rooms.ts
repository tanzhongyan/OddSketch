import { routeContract } from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { limits } from "~/server/api/rate-limit";
import { adminProcedure } from "~/server/api/trpc";
import { recordAudit } from "~/server/auth/audit";
import { logError } from "~/server/log";
import { type WorkerClient, WorkerUnavailableError, workerClient } from "~/server/worker-client";

const consoleRoute = adminProcedure.use(limits.admin);

const unavailable = (message: string) => new TRPCError({ code: "INTERNAL_SERVER_ERROR", message });

interface RoomActionSpec {
  action: "room.close" | "room.kick";
  code: string;
  baseDetail: Record<string, unknown>;
  failEvent: string;
  failPrefix: string;
  call: () => Promise<{ ok: boolean; status: number; body: unknown }>;
}

async function runRoomAction(
  ctx: {
    db: Parameters<typeof recordAudit>[0];
    ownerId: string;
    adminRole: Parameters<typeof recordAudit>[1]["actorRole"];
    requestId: string;
  },
  spec: RoomActionSpec,
): Promise<{ ok: true }> {
  let answer: { ok: boolean; status: number; body: unknown };
  try {
    answer = await spec.call();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await recordAudit(ctx.db, {
      actorId: ctx.ownerId,
      actorRole: ctx.adminRole,
      action: spec.action,
      targetType: "room",
      targetId: spec.code,
      detail: { ...spec.baseDetail, error: message },
      result: "error",
      requestId: ctx.requestId,
    });
    logError({ requestId: ctx.requestId, event: spec.failEvent, error: message });
    throw unavailable("The rooms Worker did not answer in time");
  }
  await recordAudit(ctx.db, {
    actorId: ctx.ownerId,
    actorRole: ctx.adminRole,
    action: spec.action,
    targetType: "room",
    targetId: spec.code,
    detail: {
      ...spec.baseDetail,
      workerStatus: answer.status,
      workerAnswer: answer.body,
    },
    result: answer.ok ? "ok" : "error",
    requestId: ctx.requestId,
  });
  if (answer.status === 404) {
    throw new TRPCError({ code: "NOT_FOUND", message: `Room ${spec.code} is already gone` });
  }
  if (!answer.ok) {
    throw unavailable(`${spec.failPrefix} failed with status ${answer.status}`);
  }
  return { ok: true as const };
}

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
      .mutation(({ ctx, input }) =>
        runRoomAction(ctx, {
          action: "room.close",
          code: input.code,
          baseDetail: { reason: input.reason },
          failEvent: "admin.room_close_failed",
          failPrefix: "Room close",
          call: () => client.closeRoom(input.code),
        }),
      ),

    kick: consoleRoute
      .input(routeContract["admin.rooms.kick"].input)
      .output(routeContract["admin.rooms.kick"].output)
      .mutation(({ ctx, input }) =>
        runRoomAction(ctx, {
          action: "room.kick",
          code: input.code,
          baseDetail: { userId: input.userId, reason: input.reason },
          failEvent: "admin.room_kick_failed",
          failPrefix: "Player kick",
          call: () => client.kickPlayer(input.code, input.userId),
        }),
      ),
  };
}

export const roomRoutes = createRoomRoutes();
