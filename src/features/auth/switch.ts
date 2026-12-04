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

/**
 * A switch to an existing player, kept across the OAuth redirect and reloads.
 * `switching`: the trip to the other account is under way; the return finishes the merge.
 * `choosing`: signed in to the other account, waiting for Switch or Stay a guest.
 */
export interface SwitchIntent {
  provider: SwitchProvider;
  stage: "switching" | "choosing";
  guest: KeptGuest;
  progress: GuestProgress;
  /** When the switch started, in epoch milliseconds. */
  at: number;
}

export type SwitchSettle =
  | { kind: "switched"; provider: SwitchProvider; result: MergeResult }
  | { kind: "merge_failed"; provider: SwitchProvider }
  | { kind: "choose"; intent: SwitchIntent }
  | { kind: "failed" }
  | null;

const INTENT_KEY = "oddsketch-switch";
/** An intent older than this is stale: the guest token in it has expired. */
const INTENT_MAX_AGE_MS = 30 * 60 * 1000;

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
  if (v.stage !== "switching" && v.stage !== "choosing") return null;
  if (!guest || !isText(guest.id) || !isText(guest.accessToken) || !isText(guest.refreshToken)) {
    return null;
  }
  if (!progress || !isCount(progress.points) || !isCount(progress.digs)) return null;
  if (!isCount(v.at) || now - v.at > INTENT_MAX_AGE_MS || v.at > now) return null;
  return {
    provider: v.provider,
    stage: v.stage,
    guest: { id: guest.id, accessToken: guest.accessToken, refreshToken: guest.refreshToken },
    progress: { points: progress.points, digs: progress.digs },
    at: v.at,
  };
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

/**
 * Goes back to the kept guest and signs this device out of the other account. Falls back to a new
 * guest only when the kept one cannot be restored, so the visitor is never left signed out.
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
  return ensureGuestSession();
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
  saveIntent({ provider, stage: "switching", guest, progress, at: options?.now ?? Date.now() });
  try {
    const redirectTo = safeReturnUrl(options?.redirectTo);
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
 * Settles a kept switch on page load. A finished trip merges the guest; a trip that came back
 * without the other account goes back to the guest; a pending choice asks again.
 */
export async function settleSwitch(mergeGuest: MergeGuest): Promise<SwitchSettle> {
  const intent = readIntent();
  if (!intent) return null;
  let user: Awaited<ReturnType<typeof sessionUser>>;
  try {
    user = await sessionUser();
  } catch {
    user = null;
  }
  if (!user || user.anonymous || user.id === intent.guest.id) {
    if (!user) await restoreGuest(intent.guest);
    clearIntent();
    return intent.stage === "switching" ? { kind: "failed" } : null;
  }
  if (intent.stage === "choosing") return { kind: "choose", intent };
  try {
    const result = await finishSwitch(intent, mergeGuest);
    return { kind: "switched", provider: intent.provider, result };
  } catch {
    return { kind: "merge_failed", provider: intent.provider };
  }
}
