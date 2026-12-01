import type { RouteInput, RouteOutput, RoutePath } from "@repo/shared/contract";
import { describe, expectTypeOf, it } from "vitest";
import type { RouterInputs, RouterOutputs } from "~/trpc/react";

type At<T, P extends string> = P extends `${infer Head}.${infer Rest}`
  ? Head extends keyof T
    ? At<T[Head], Rest>
    : never
  : P extends keyof T
    ? T[P]
    : never;

/** Same list as `contract.test.ts`: routes still on their pillar's old shapes. */
type Pending =
  | `daily.${"today" | "submit" | "distribution" | "history"}`
  | `rooms.${"create" | "lookup"}`
  | `ads.${"list" | "submit" | "report"}`
  | `votes.${"duel" | "cast"}`
  | `admin.${"hideAd" | "approveAd" | "rejectAd" | "reviewReports" | "seedCampaign" | "advanceCampaign"}`;

type Checked = Exclude<RoutePath, Pending>;

type Same<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type NoInput<T> = [T] extends [undefined] ? void : T;

type OutputDrift = { [P in Checked]: Same<At<RouterOutputs, P>, RouteOutput<P>> };
type InputDrift = { [P in Checked]: Same<At<RouterInputs, P>, NoInput<RouteInput<P>>> };
type AllTrue = { [P in Checked]: true };

describe("router types against routeContract", () => {
  it("RouterOutputs equal the contract outputs", () => {
    expectTypeOf<OutputDrift>().toEqualTypeOf<AllTrue>();
  });

  it("RouterInputs equal the contract inputs", () => {
    expectTypeOf<InputDrift>().toEqualTypeOf<AllTrue>();
  });
});
