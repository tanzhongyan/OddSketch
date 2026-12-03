/** `usd-4` as `USD 4`. */
export function sponsorTierLabel(tier: string): string {
  return tier.replace(/^([a-z]+)-/, (_, code: string) => `${code.toUpperCase()} `);
}
