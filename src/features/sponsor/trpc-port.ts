import type { RouteInput, RouteOutput, RoutePath } from "@repo/shared/contract";
import type { SponsorPort } from "./fixtures";

type Query<P extends RoutePath> = { query(input: RouteInput<P>): Promise<RouteOutput<P>> };
type Mutation<P extends RoutePath> = { mutate(input: RouteInput<P>): Promise<RouteOutput<P>> };

/** The slice of the tRPC client this port calls; the real client from `useTRPCClient` fits it. */
export interface SponsorClient {
  sponsor: {
    tiers: Query<"sponsor.tiers">;
    checkout: Mutation<"sponsor.checkout">;
    checkoutStatus: Query<"sponsor.checkoutStatus">;
  };
  profile: { me: Query<"profile.me"> };
}

/** The SponsorPort over the `sponsor` and `profile` routes. The price never leaves the server. */
export function createTrpcSponsorPort(client: SponsorClient): SponsorPort {
  return {
    tiers: () => client.sponsor.tiers.query(undefined),
    checkout: (input) => client.sponsor.checkout.mutate(input),
    checkoutStatus: (input) => client.sponsor.checkoutStatus.query(input),
    isLinked: async () => (await client.profile.me.query(undefined)).linked,
  };
}
