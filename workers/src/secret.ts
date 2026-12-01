import { WORKER_SECRET_HEADER } from "@repo/shared/contract";

const encoder = new TextEncoder();

/** Compares two strings in constant time for their length; different lengths never match. */
export function safeEqual(a: string, b: string): boolean {
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  if (left.byteLength !== right.byteLength) {
    crypto.subtle.timingSafeEqual(left, left);
    return false;
  }
  return crypto.subtle.timingSafeEqual(left, right);
}

/** True when the request carries the app's `WORKER_SECRET` in `WORKER_SECRET_HEADER`. */
export function hasWorkerSecret(request: Request, env: Pick<Env, "WORKER_SECRET">): boolean {
  const given = request.headers.get(WORKER_SECRET_HEADER);
  return Boolean(env.WORKER_SECRET) && given !== null && safeEqual(given, env.WORKER_SECRET);
}
