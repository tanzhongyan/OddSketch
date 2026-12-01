/** One JSON log line. Callers pass paths without query strings and never a token or secret. */
export function logLine(fields: Record<string, string | number | boolean | null>): void {
  console.log(JSON.stringify({ at: new Date().toISOString(), ...fields }));
}
