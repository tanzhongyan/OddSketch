/** `sgd-15` as `SGD 15`. */
export function sponsorTierLabel(tier: string): string {
  return tier.replace(/^([a-z]+)-/, (_, code: string) => `${code.toUpperCase()} `);
}
