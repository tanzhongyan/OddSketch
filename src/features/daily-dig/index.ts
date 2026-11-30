// Pure exports: safe for server code (routers, scripts) and client code alike.

// UI exports
export { DailyPage } from "./components/daily-page";
export { Shaft } from "./components/shaft";
export { ShareButton } from "./components/share-button";
export {
  clearPending,
  type KeyValueStore,
  loadPending,
  PENDING_KEY,
  savePending,
} from "./pending";
export {
  FOG,
  rarityToDepth,
  STRATA,
  type Stratum,
  type StratumId,
  stratumName,
} from "./rarity";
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
  promptForDate,
  type ScheduledPrompt,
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
  type HistoryInput,
  type HistoryItem,
  type HistorySchema,
  historyInputSchema,
  historySchema,
  type LabelRarity,
  type LabelRarityInput,
  type LabelSchema,
  labelRarityInputSchema,
  labelRaritySchema,
  labelSchema,
  type Result,
  resultSchema,
  type StratumIdSchema,
  type SubmitInput,
  stratumIdSchema,
  submitInputSchema,
  type Today,
  todaySchema,
} from "./schemas/daily";
export {
  buildShareText,
  SHARE_URL,
} from "./share";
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
export {
  CREDIT_LINE,
  type Difficulty,
  EXCLUDED_CLASSES,
  HAUNTED_WEEK,
  type Mood,
  ROTATION,
  roomEligible,
  THEMES,
  type Theme,
  themeById,
  WILDCARDS,
} from "./themes";
export {
  answerFromGuesses,
  isValidAnswer,
  VALID_CONFIDENCE_MIN,
} from "./validity";
