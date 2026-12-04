import {
  ensureGuestSession,
  getSupabaseBrowserClient,
  type LinkProvider,
  type LinkResult,
  type MergeGuest,
  type MergeResult,
  safeReturnUrl,
} from "./client";

/** The guest session kept while the player signs in to another account. */
export interface KeptGuest {
  id: string;
  accessToken: string;
  refreshToken: string;
}

/** What the guest brings along: points and Daily digs. */
export interface GuestProgress {
  points: number;
  digs: number;
}

export type SwitchProvider = LinkProvider | "email";

interface IntentBase {
  provider: SwitchProvider;
  guest: KeptGuest;
  progress: GuestProgress;
  /** When the switch started, in epoch milliseconds. */
  at: number;
}

/**
 * A switch to an existing player, kept across the OAuth redirect and reloads.
 * `switching`: the trip to the other account is under way; only the return that carries `nonce`
 * finishes the merge. `choosing`: signed in to `playerId`, waiting for Switch or Stay a guest.
 * `unfinished`: a trip came back signed in to `playerId` without its nonce, so the player confirms.
 */
export type SwitchIntent =
  | (IntentBase & { stage: "switching"; nonce: string })
  | (IntentBase & { stage: "choosing" | "unfinished"; playerId: string });

export type SwitchSettle =
  | { kind: "switched"; provider: SwitchProvider; result: MergeResult }
  | { kind: "merge_failed"; provider: SwitchProvider }
  | { kind: "choose"; intent: SwitchIntent }
  | { kind: "unfinished"; intent: SwitchIntent }
  | { kind: "failed" }
  | { kind: "guest_lost" }
  | null;

const INTENT_KEY = "oddsketch-switch";
/** The query parameter that ties an OAuth return to the trip `startSwitch` began. */
const NONCE_PARAM = "switch";
/** An intent older than this is stale: no OAuth trip or choice takes that long. */
const INTENT_MAX_AGE_MS = 10 * 60 * 1000;
/** `restoreGuest` could not bring the kept guest back; a new guest session replaced it. */
export const GUEST_LOST = "guest_lost";

function localStore(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

const isText = (v: unknown): v is string => typeof v === "string" && v !== "";
const isCount = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

/** Reads a stored intent, or null when it is missing, malformed or older than `now` allows. */
export function parseIntent(raw: string | null, now: number): SwitchIntent | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const guest = v.guest as Record<string, unknown> | undefined;
  const progress = v.progress as Record<string, unknown> | undefined;
  if (v.provider !== "google" && v.provider !== "email") return null;
  if (!guest || !isText(guest.id) || !isText(guest.accessToken) || !isText(guest.refreshToken)) {
    return null;
  }
  if (!progress || !isCount(progress.points) || !isCount(progress.digs)) return null;
  if (!isCount(v.at) || now - v.at > INTENT_MAX_AGE_MS || v.at > now) return null;
  const base: IntentBase = {
    provider: v.provider,
    guest: { id: guest.id, accessToken: guest.accessToken, refreshToken: guest.refreshToken },
    progress: { points: progress.points, digs: progress.digs },
    at: v.at,
  };
  if (v.stage === "switching" && isText(v.nonce)) {
    return { ...base, stage: "switching", nonce: v.nonce };
  }
  if ((v.stage === "choosing" || v.stage === "unfinished") && isText(v.playerId)) {
    return { ...base, stage: v.stage, playerId: v.playerId };
  }
  return null;
}

export function readIntent(now = Date.now()): SwitchIntent | null {
  const store = localStore();
  const intent = parseIntent(store?.getItem(INTENT_KEY) ?? null, now);
  if (!intent) store?.removeItem(INTENT_KEY);
  return intent;
}

export function saveIntent(intent: SwitchIntent): void {
  localStore()?.setItem(INTENT_KEY, JSON.stringify(intent));
}

export function clearIntent(): void {
  localStore()?.removeItem(INTENT_KEY);
}

interface SessionLike {
  access_token: string;
  refresh_token: string;
  user: { id: string; is_anonymous?: boolean };
}

/** The signed-in user, or null with no session. */
async function sessionUser(): Promise<{ id: string; anonymous: boolean; token: string } | null> {
  const { data } = await getSupabaseBrowserClient().auth.getSession();
  const session = data.session;
  if (!session) return null;
  return {
    id: session.user.id,
    anonymous: session.user.is_anonymous === true,
    token: session.access_token,
  };
}

/** The current guest session, or null when the visitor is not a guest. */
export async function keepGuest(): Promise<KeptGuest | null> {
  try {
    const { data } = await getSupabaseBrowserClient().auth.getSession();
    const session = data.session;
    if (!session || session.user.is_anonymous !== true) return null;
    return {
      id: session.user.id,
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
    };
  } catch {
    return null;
  }
}

/** The signed-in player's id, or null for a guest or no session. */
export async function signedInPlayerId(): Promise<string | null> {
  try {
    const user = await sessionUser();
    return user && !user.anonymous ? user.id : null;
  } catch {
    return null;
  }
}

/**
 * Goes back to the kept guest and signs this device out of the other account. When the kept guest
 * cannot come back it starts a new guest, so the visitor is never left signed out, and reports
 * `guest_lost` so the caller can say so.
 */
export async function restoreGuest(guest: KeptGuest): Promise<LinkResult> {
  try {
    const client = getSupabaseBrowserClient();
    const other = await sessionUser();
    const { error } = await client.auth.setSession({
      access_token: guest.accessToken,
      refresh_token: guest.refreshToken,
    });
    if (!error) {
      if (other && !other.anonymous && other.id !== guest.id) {
        await client.auth.admin.signOut(other.token, "local").catch(() => undefined);
      }
      return { ok: true };
    }
    await client.auth.signOut({ scope: "local" });
  } catch {
    // Fall through to a new guest.
  }
  await ensureGuestSession();
  return { ok: false, message: GUEST_LOST };
}

/** `wanted` (or the current page) with this trip's nonce in the query. */
function returnUrlWithNonce(wanted: string | undefined, nonce: string): string | undefined {
  const base = safeReturnUrl(wanted);
  if (!base) return undefined;
  const url = new URL(base);
  url.searchParams.set(NONCE_PARAM, nonce);
  return url.toString();
}

/** The nonce in the address bar, removed from it so a reload cannot replay it. */
function takeReturnNonce(): string | null {
  if (typeof window === "undefined") return null;
  const url = new URL(window.location.href);
  const nonce = url.searchParams.get(NONCE_PARAM);
  if (nonce === null) return null;
  url.searchParams.delete(NONCE_PARAM);
  window.history.replaceState(window.history.state, "", url.toString());
  return nonce;
}

/**
 * Keeps the guest, then signs in to the player that owns this identity. The OAuth return finishes
 * the merge in `settleSwitch`.
 */
export async function startSwitch(
  provider: LinkProvider,
  progress: GuestProgress,
  options?: { redirectTo?: string; now?: number },
): Promise<LinkResult> {
  const guest = await keepGuest();
  if (!guest) return { ok: false, message: "no_guest_session" };
  const nonce = crypto.randomUUID();
  saveIntent({
    provider,
    stage: "switching",
    nonce,
    guest,
    progress,
    at: options?.now ?? Date.now(),
  });
  try {
    const redirectTo = returnUrlWithNonce(options?.redirectTo, nonce);
    const { error } = await getSupabaseBrowserClient().auth.signInWithOAuth({
      provider,
      ...(redirectTo ? { options: { redirectTo } } : {}),
    });
    if (!error) return { ok: true };
    clearIntent();
    return { ok: false, message: error.message };
  } catch (err) {
    clearIntent();
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
}

const finishing = new Map<string, Promise<MergeResult>>();

/**
 * Merges the kept guest into the signed-in player once. A double click or a second caller shares
 * the call in flight; the server merge is idempotent, so a retry after a reload moves nothing twice.
 */
export function finishSwitch(intent: SwitchIntent, mergeGuest: MergeGuest): Promise<MergeResult> {
  const id = intent.guest.id;
  const running = finishing.get(id);
  if (running) return running;
  const run = mergeGuest(intent.guest.accessToken).finally(() => {
    clearIntent();
    finishing.delete(id);
  });
  finishing.set(id, run);
  return run;
}

/**
 * Settles a kept switch on page load. Only the return of this trip merges on its own. A return that
 * lost its nonce while a player is signed in asks first; with no session it goes back to the guest.
 * A pending choice asks again.
 */
export async function settleSwitch(mergeGuest: MergeGuest): Promise<SwitchSettle> {
  const nonce = takeReturnNonce();
  const intent = readIntent();
  if (!intent) return null;
  const thisTrip = intent.stage === "switching" && nonce === intent.nonce;
  if (intent.stage === "switching" && nonce !== null && !thisTrip) {
    // Another trip's return: this intent can never finish.
    clearIntent();
    return null;
  }
  let user: Awaited<ReturnType<typeof sessionUser>>;
  try {
    user = await sessionUser();
  } catch {
    user = null;
  }
  if (!user) {
    const restored = await restoreGuest(intent.guest);
    clearIntent();
    if (!restored.ok) return { kind: "guest_lost" };
    return intent.stage === "switching" ? { kind: "failed" } : null;
  }
  if (user.anonymous || user.id === intent.guest.id) {
    // Still a guest with no return yet: the trip may still come back before the intent expires.
    if (intent.stage === "switching" && !thisTrip) return null;
    clearIntent();
    return intent.stage === "switching" ? { kind: "failed" } : null;
  }
  if (intent.stage !== "switching") {
    if (user.id !== intent.playerId) {
      clearIntent();
      return null;
    }
    return intent.stage === "choosing"
      ? { kind: "choose", intent }
      : { kind: "unfinished", intent };
  }
  if (!thisTrip) {
    const { provider, guest, progress, at } = intent;
    const unfinished: SwitchIntent = {
      provider,
      guest,
      progress,
      at,
      stage: "unfinished",
      playerId: user.id,
    };
    saveIntent(unfinished);
    return { kind: "unfinished", intent: unfinished };
  }
  try {
    const result = await finishSwitch(intent, mergeGuest);
    return { kind: "switched", provider: intent.provider, result };
  } catch {
    return { kind: "merge_failed", provider: intent.provider };
  }
}

/** Keeps a pending intent honest as auth changes on this page. */
function onAuthChange(event: string, session: SessionLike | null): void {
  const intent = readIntent();
  if (!intent) return;
  if (event === "SIGNED_OUT") {
    clearIntent();
    return;
  }
  if (!session) return;
  if (session.user.id === intent.guest.id) {
    // supabase-js rotated the guest's tokens; the kept copy must follow or it can never come back.
    saveIntent({
      ...intent,
      guest: {
        id: intent.guest.id,
        accessToken: session.access_token,
        refreshToken: session.refresh_token,
      },
    });
    return;
  }
  if (event !== "SIGNED_IN") return;
  // The trip's own return is read by settleSwitch on the next page load, never here.
  if (intent.stage === "switching" || session.user.id !== intent.playerId) clearIntent();
}

/** Watches auth changes for a pending switch. Returns the unsubscribe. */
export function watchSwitch(): () => void {
  try {
    const { data } = getSupabaseBrowserClient().auth.onAuthStateChange((event, session) =>
      onAuthChange(event, session),
    );
    return () => data.subscription.unsubscribe();
  } catch {
    return () => undefined;
  }
}
