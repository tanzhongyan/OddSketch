import { timingSafeEqual } from "node:crypto";
import { WORKER_SECRET_HEADER } from "@repo/shared/contract";
import { env } from "~/shared/config/env";

/** True when the request carries `WORKER_SECRET` in the Worker header. Compares in constant time. */
export function workerAuthorized(request: Request): boolean {
  const secret = env.WORKER_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get(WORKER_SECRET_HEADER) ?? "");
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
