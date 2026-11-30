import { env } from "~/shared/config/env";

/** Base address of the realtime Worker, or null when the deployment has none configured. */
export function roomsBaseUrl(): string | null {
  return env.NEXT_PUBLIC_ROOMS_URL?.replace(/\/$/, "") ?? null;
}
