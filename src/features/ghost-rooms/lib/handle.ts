/** Trims, strips control characters, caps at 40 characters; "Player" when fewer than 3 remain. */
export function clampHandle(raw: string): string {
  const cleaned = Array.from(raw.replace(/\p{Cc}/gu, "").trim())
    .slice(0, 40)
    .join("")
    .trim();
  return Array.from(cleaned).length >= 3 ? cleaned : "Player";
}
