import { describe, expect, it } from "vitest";
import * as contract from "./index";
import { CLASS_NAMES } from "./index";

type Kind = "schema" | "function" | "list" | "record" | "number" | "string";

/** Every public runtime name of the contract, by the kind of value it must be. */
const PUBLIC_NAMES: Record<string, Kind> = {
  roomCodeSchema: "schema",
  userIdSchema: "schema",
  themeIdSchema: "schema",
  labelSchema: "schema",
  dateSchema: "schema",
  cosmeticIdSchema: "schema",
  timestampSchema: "schema",
  STROKE_BATCH_MS: "number",
  PUBLIC_ROOMS_MAX: "number",
  roomNameSchema: "schema",
  ROOM_NAMES: "list",
  roomInitBodySchema: "schema",
  roomKickBodySchema: "schema",
  lobbyCardsResponseSchema: "schema",
  adminRoomViewSchema: "schema",
  workerBodyFixtures: "record",
  roundSchema: "schema",
  scheduleDaySchema: "schema",
  requestPrizesSchema: "schema",
  requestRowSchema: "schema",
  requestDetailSchema: "schema",
  updateDraftInputSchema: "schema",
  pageSchema: "function",
  mergeGuestInputSchema: "schema",
  mergeGuestOutputSchema: "schema",
  PRIZE_PLACES_MAX: "number",
  ONE_SIDED_MIN_VOTES: "number",
  adminScheduleInputSchema: "schema",
  adminDailyOverrideInputSchema: "schema",
  GUESS_BROADCAST_MS: "number",
  INFERENCE_INTERVAL_MS: "number",
  LOBBY_UPDATE_MS: "number",
  CHAT_MIN_INTERVAL_MS: "number",
  RECONNECT_GRACE_MS: "number",
  TURN_PAUSE_MS: "number",
  APP_ERROR_CODES: "list",
  ROOM_ERROR_CODES: "list",
  SUBMIT_REJECT_REASONS: "list",
  CLOSE_CODES: "record",
  APP_ERROR_TABLE: "record",
  TRPC_HTTP_STATUS: "record",
  strokeSchema: "schema",
  drawingSchema: "schema",
  canvasOpSchema: "schema",
  validateDrawing: "function",
  drawingByteSize: "function",
  roomSettingsSchema: "schema",
  SETTING_LIMITS: "record",
  defaultSettings: "function",
  roomPhaseSchema: "schema",
  turnIdSchema: "schema",
  playerSchema: "schema",
  turnSchema: "schema",
  standingSchema: "schema",
  roomSnapshotSchema: "schema",
  lobbyCardSchema: "schema",
  PROTOCOL_VERSION: "number",
  clientMessageSchema: "schema",
  serverMessageSchema: "schema",
  lobbyMessageSchema: "schema",
  MESSAGE_SIZE_CAPS: "record",
  parseMessage: "function",
  readMessage: "function",
  CLASS_NAMES: "list",
  DAILY_POINTS_CAP: "number",
  ROOM_POINTS_RATE: "number",
  ROOM_WIN_BONUS: "number",
  ROOM_POINTS_DAILY_MAX: "number",
  VOTE_POINTS: "number",
  VOTE_POINTS_DAILY_MAX: "number",
  POWERUP_DAILY_USES_MAX: "number",
  POWERUP_HELD_MAX: "number",
  routeContract: "record",
  MATCH_RESULT_PATH: "string",
  WORKER_SECRET_HEADER: "string",
  routeFixtures: "record",
  clientMessageFixtures: "record",
  serverMessageFixtures: "record",
  lobbyMessageFixtures: "record",
  scriptedMatch: "list",
  ROOM_THEMES: "list",
  fuseMs: "function",
  nextHolder: "function",
  roomBonus: "function",
  applyTurnResult: "function",
  addPoints: "function",
  unusedClasses: "function",
  pickNextTheme: "function",
  nextCategory: "function",
  poolProblem: "function",
  decideSubmit: "function",
  rankStandings: "function",
  evaluateEnd: "function",
  electHost: "function",
  filterText: "function",
  FUSE_FLOOR_MS: "number",
  ANSWER_POINTS: "number",
  TIER_ROOM_BONUS: "record",
  SURVIVAL_POINTS_PER_LAP: "number",
  ROOM_CATEGORY_MIN_UNUSED: "number",
  ROOM_SMALL_THEME_CLASSES: "number",
  FIXTURE_THEME_POOL: "list",
  CATEGORY_POOL_MAX: "number",
  createFakeChannel: "function",
  POWER_UP_IDS: "list",
  powerUpIdSchema: "schema",
  POWER_UP_MODES: "list",
  POWER_UP_DEFS: "record",
  POWER_UP_SEED_PRICES: "record",
  POWER_UP_PRICE_FLOOR: "number",
  EXTRA_TIME_MS: "number",
  PEEK_DOODLES_PER_CLASS: "number",
  POWERUP_PROOF_TTL_MS: "number",
  POWERUP_PROOF_SKEW_MS: "number",
  POWERUP_PROOF_MAX_CHARS: "number",
  proofClaimsSchema: "schema",
  encodeClaims: "function",
  decodeProof: "function",
  signProof: "function",
  verifyProof: "function",
  createProofKey: "function",
  POWER_UP_REJECT_REASONS: "list",
  powerUpVoidBodySchema: "schema",
  purchaseProofFixture: "record",
  SPONSOR_TIER_IDS: "list",
  sponsorCheckoutInputSchema: "schema",
  FLAG_REGISTRY: "record",
  FLAG_NAMES: "list",
  flagsSchema: "schema",
};

const kindOf = (value: unknown): Kind | "other" => {
  if (typeof value === "function") return "function";
  if (typeof value === "number") return "number";
  if (typeof value === "string") return "string";
  if (Array.isArray(value)) return "list";
  if (typeof value === "object" && value !== null) {
    return "safeParse" in value ? "schema" : "record";
  }
  return "other";
};

describe("contract barrel", () => {
  it.each(Object.entries(PUBLIC_NAMES))("exports %s as a %s", (name, kind) => {
    expect(contract, name).toHaveProperty(name);
    expect(kindOf((contract as Record<string, unknown>)[name])).toBe(kind);
  });

  it("lists the 345 model labels once each, in model output order", () => {
    expect(CLASS_NAMES).toHaveLength(345);
    expect(new Set(CLASS_NAMES).size).toBe(345);
    expect(CLASS_NAMES.slice(0, 3)).toEqual(["flashlight", "belt", "mushroom"]);
  });
});
