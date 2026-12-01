import { requestDescriptionSchema } from "@repo/shared/contract";

export function parseDescription(
  text: string,
): { ok: true; value: string } | { ok: false; error: string } {
  const result = requestDescriptionSchema.safeParse(text);
  return result.success
    ? { ok: true, value: result.data }
    : { ok: false, error: result.error.issues[0]?.message ?? "Invalid description" };
}
