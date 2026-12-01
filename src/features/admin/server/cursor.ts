import { TRPCError } from "@trpc/server";
import type { z } from "zod";

/** Encodes a cursor payload as URL-safe base64 JSON. */
export function encodeCursor(payload: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

/** Decodes and validates a cursor payload; throws BAD_REQUEST on malformed cursors. */
export function decodeCursor<S extends z.ZodType>(cursor: string, schema: S): z.output<S> {
  try {
    const raw = Buffer.from(cursor, "base64url").toString("utf8");
    const parsed = schema.safeParse(JSON.parse(raw));
    if (parsed.success) return parsed.data;
  } catch {
    // Fall through to BAD_REQUEST.
  }
  throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid cursor" });
}
