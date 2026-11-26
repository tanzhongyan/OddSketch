import { TRPCError } from "@trpc/server";

export function notImplemented(owner: string): never {
  throw new TRPCError({
    code: "NOT_IMPLEMENTED",
    message: `Owned by the ${owner} spec`,
  });
}
