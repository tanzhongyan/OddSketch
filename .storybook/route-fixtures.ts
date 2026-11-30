import type { MockMap } from "./mock-providers";

/**
 * Canned tRPC answers by procedure path, shared by every story. Stories add or override entries
 * through `MockAppProviders mocks`. Entries here become the contract's route fixtures
 * (`packages/shared/contract/fixtures/routes.ts`) once that file lands; a value may also be a
 * function of the procedure input.
 */
export const routeFixtures: MockMap = {};
