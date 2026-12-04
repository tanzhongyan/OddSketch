// Pure exports: safe for server code (routers, scripts) and client code alike.

export { CREDIT_LINE } from "@repo/shared/contract";
// UI exports
export { DailyPage } from "./components/daily-page";
export { Shaft } from "./components/shaft";
export { ShareButton } from "./components/share-button";
export { SoundToggle } from "./components/sound-toggle";
export { ThingsThatCount } from "./components/things-that-count";
export { useSoundSetting } from "./components/use-sound-setting";
export { type TodayProgress, useTodayProgress } from "./components/use-today-progress";
export { type HintRow, thingsThatCount } from "./hints";
export {
  CORE_METRES,
  LAYERS,
  type Layer,
  type LayerId,
  layerById,
  layerOf,
  MAX_TOTAL_METRES,
  roundDepth,
  totalDepth,
} from "./layers";
export {
  clearPending,
  type KeyValueStore,
  loadPending,
  PENDING_KEY,
  removePending,
  savePending,
} from "./pending";
export {
  DAY_MAX_HARD,
  DAY_MAX_SHARED_CLASSES,
  dayLayout,
  ROTATION_MAX_SALT,
  ROTATION_MIN_GAP_DAYS,
  SCHEDULE_EPOCH,
  type ScheduledDay,
  type ScheduledSlot,
  scheduleForDate,
  type ValidDayResult,
  validDay,
} from "./rotation";
export {
  COUNTDOWN_MS,
  GUESS_INTERVAL_MS,
  initialRound,
  ROUND_MS,
  type RoundEvent,
  type RoundPhase,
  type RoundState,
  roundClock,
  roundReducer,
} from "./round";
export { fixtureToday } from "./run/fixture-port";
export {
  addDays,
  dayNumber,
  isSubmittableDate,
  isValidDateString,
  LAUNCH_DATE,
  nextPromptAt,
  utcDate,
  YESTERDAY_GRACE_END_UTC_HOUR,
} from "./schedule";
export {
  type DateSchema,
  type Distribution,
  type DistributionInput,
  dateSchema,
  distributionInputSchema,
  distributionSchema,
  type FailRatesInput,
  failRatesInputSchema,
  failRatesSchema,
  type HistoryInput,
  type HistoryItem,
  type HistorySchema,
  historyInputSchema,
  historySchema,
  type LabelSchema,
  labelSchema,
  layerIdSchema,
  type Result,
  resultSchema,
  roundSchema,
  type SubmitInput,
  type Summary,
  type SummaryInput,
  submitInputSchema,
  summaryInputSchema,
  summarySchema,
  type ThemeFailRate,
  type Today,
  tierSchema,
  todaySchema,
} from "./schemas/daily";
export {
  buildShareCard,
  FAIL_SQUARE,
  type ShareCard,
  type ShareRound,
  TIER_SQUARE,
} from "./share";
export {
  dailyShareUrl,
  parseSharedDepth,
  SHARED_DEPTH_PARAM,
  type SharedDailyResult,
} from "./share-link";
export {
  currentStreak,
  STREAK_BONUS,
  streakBonusFor,
} from "./streak";
export {
  classifySubmitError,
  planRetry,
  type RetryAction,
  retryDelayMs,
  type SubmitOutcome,
} from "./submit-outcome";
export { answerFromGuesses, isValidAnswer, type Outcome, outcomeOf } from "./validity";
