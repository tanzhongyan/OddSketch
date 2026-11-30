import type { RunDistribution, RunResult, RunSubmitInput, RunSummary, RunToday } from "./model";

/**
 * Everything the run needs from a server. The page passes `createFixtureRunPort()` today; the
 * tRPC-backed port replaces it when the seven-round `daily` router lands, with no caller change.
 */
export interface DailyRunPort {
  today(): Promise<RunToday>;
  submit(input: RunSubmitInput): Promise<RunResult>;
  distribution(input: { date: string; round: number }): Promise<RunDistribution>;
  summary(input: { date: string }): Promise<RunSummary>;
}
