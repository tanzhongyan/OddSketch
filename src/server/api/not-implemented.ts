import { TRPCError } from "@trpc/server";

/** The body of a contract route whose owning spec has not built it yet. */
export function notImplemented(owner: string): never {
  throw new TRPCError({ code: "NOT_IMPLEMENTED", message: `Owned by the ${owner} spec` });
}
