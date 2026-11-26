const UNIQUE_VIOLATION = "23505";
const MAX_CAUSE_DEPTH = 3;

/**
 * Returns true when an error (or its cause chain up to 3 levels) carries Postgres code 23505.
 */
export function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (
    let depth = 0;
    depth < MAX_CAUSE_DEPTH && current !== null && typeof current === "object";
    depth++
  ) {
    if ((current as { code?: unknown }).code === UNIQUE_VIOLATION) {
      return true;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}
