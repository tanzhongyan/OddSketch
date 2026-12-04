"use client";

import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import {
  clearAuthReturn,
  clearLinkAttempt,
  type LinkProvider,
  type MergeGuest,
  type SignInOutcome,
  settleAuthReturn,
} from "./client";
import { type EmailResult, logInWithPassword } from "./email";
import {
  clearIntent,
  finishSwitch,
  type GuestProgress,
  keepGuest,
  restoreGuest,
  type SwitchIntent,
  type SwitchProvider,
  saveIntent,
  settleSwitch,
  signedInPlayerId,
  startSwitch,
  watchSwitch,
} from "./switch";

const PROVIDER_LABEL: Record<LinkProvider, string> = { google: "Google" };
const SIGN_IN_FAILED = "Sign-in did not finish. Try again.";
const GUEST_LOST_MESSAGE = "We couldn't bring back your guest progress. You are a new guest.";
const NO_PROGRESS: GuestProgress = { points: 0, digs: 0 };

/** The one caller that settles sign-ins: it merges a kept guest, refetches and reads players. */
export interface SignInSettle {
  mergeGuest: MergeGuest;
  /** Refetches every query and resolves the signed-in player's handle. */
  refresh: () => Promise<string | null>;
  /** The current guest's points and Daily digs. */
  readProgress: () => Promise<GuestProgress>;
  /** The signed-in player's handle and points. */
  readPlayer: () => Promise<{ handle: string; points: number }>;
}

export interface SwitchPlayer {
  handle: string;
  points: number;
}

/**
 * The shared switch dialog: `conflict` before the OAuth trip, `choosing` once signed in to it,
 * `unfinished` when a trip came back without its nonce and the player confirms the merge.
 */
export type SwitchDialogState =
  | { open: false }
  | {
      open: true;
      stage: "conflict" | "choosing" | "unfinished";
      provider: SwitchProvider;
      /** The other account's player, once it is known. */
      player: SwitchPlayer | null;
      /** The guest's progress, once it is known. */
      progress: GuestProgress | null;
      pending: boolean;
      error: string | null;
      intent: SwitchIntent | null;
    };

const CLOSED: SwitchDialogState = { open: false };
let state: SwitchDialogState = CLOSED;
const listeners = new Set<() => void>();

function set(next: SwitchDialogState) {
  state = next;
  for (const listener of listeners) listener();
}

function patch(update: Partial<Extract<SwitchDialogState, { open: true }>>) {
  if (state.open) set({ ...state, ...update });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The switch dialog's state, for the one dialog the account menu mounts. */
export function useSwitchDialog(): SwitchDialogState {
  const read = () => state;
  // Only client actions open it, after hydration, so the server and hydration snapshots stay closed.
  return useSyncExternalStore(subscribe, read, read);
}

/**
 * The account menu's settle, kept so a sign-in on any surface can switch players. The menu sits in
 * the header of every page and registers it on each render.
 */
let activeSettle: SignInSettle | undefined;

export function registerSettle(settle: SignInSettle): void {
  activeSettle = settle;
}

/** The toast for a settled sign-in, or null when it needs none. */
export function signInToast(outcome: SignInOutcome, handle: string | null): string | null {
  const who = `Signed in as ${handle ?? "your player"}.`;
  switch (outcome?.kind) {
    case "linked":
      return `${who} Your guest progress came with you.`;
    case "merged":
      return outcome.result.merged ? `${who} Your guest points and items came with you.` : who;
    case "merge_failed":
      return `${who} Your guest points stayed behind.`;
    case "failed":
      return SIGN_IN_FAILED;
    default:
      return null;
  }
}

async function announce(outcome: SignInOutcome): Promise<void> {
  const handle = (await activeSettle?.refresh()) ?? null;
  const message = signInToast(outcome, handle);
  if (!message) return;
  if (outcome?.kind === "failed") toast.error(message);
  else toast.success(message);
}

function openConflict(provider: LinkProvider) {
  set({
    open: true,
    stage: "conflict",
    provider,
    player: null,
    progress: null,
    pending: false,
    error: null,
    intent: null,
  });
  void activeSettle
    ?.readProgress()
    .then((progress) => patch({ progress }))
    .catch(() => undefined);
}

function openChoice(intent: SwitchIntent) {
  set({
    open: true,
    stage: intent.stage === "unfinished" ? "unfinished" : "choosing",
    provider: intent.provider,
    player: null,
    progress: intent.progress,
    pending: false,
    error: null,
    intent,
  });
  void activeSettle
    ?.readPlayer()
    .then((player) => patch({ player }))
    .catch(() => undefined);
}

async function merge(intent: SwitchIntent, mergeGuest: MergeGuest): Promise<SignInOutcome> {
  try {
    const result = await finishSwitch(intent, mergeGuest);
    return { kind: "merged", provider: intent.provider, result };
  } catch {
    return { kind: "merge_failed", provider: intent.provider };
  }
}

/** Switch: before the trip it opens the provider once; after it merges the guest once. */
export async function chooseSwitch(): Promise<void> {
  const settle = activeSettle;
  if (!state.open || state.pending || !settle) return;
  patch({ pending: true, error: null });
  if (state.stage === "conflict" && state.provider !== "email") {
    const provider = state.provider;
    const result = await startSwitch(provider, state.progress ?? NO_PROGRESS);
    if (!result.ok) {
      patch({ pending: false, error: `Could not open ${PROVIDER_LABEL[provider]}. Try again.` });
    }
    return;
  }
  const intent = state.intent;
  if (!intent) return set(CLOSED);
  const outcome = await merge(intent, settle.mergeGuest);
  set(CLOSED);
  await announce(outcome);
}

/** Stay a guest: keeps the guest session and signs this device out of the other account. */
export async function chooseStay(): Promise<void> {
  if (!state.open || state.pending) return;
  if (state.stage === "conflict" || !state.intent) {
    clearLinkAttempt();
    set(CLOSED);
    return;
  }
  const intent = state.intent;
  patch({ pending: true, error: null });
  const result = await restoreGuest(intent.guest);
  clearIntent();
  set(CLOSED);
  await activeSettle?.refresh();
  if (result.ok) toast.success("Still playing as a guest. Your progress stays here.");
  else toast.error(GUEST_LOST_MESSAGE);
}

/**
 * Email log-in from a guest: reads the guest's progress first, signs in, then asks before merging.
 * A guest with nothing to bring along merges at once with no question.
 */
export async function logInAndSwitch(email: string, password: string): Promise<EmailResult> {
  const settle = activeSettle;
  const before = settle ? await keepGuest() : null;
  const progress =
    before && settle ? await settle.readProgress().catch(() => NO_PROGRESS) : NO_PROGRESS;
  const result = await logInWithPassword(email, password);
  if (!result.ok) return result;
  if (!settle) return { ok: true };
  const guest = result.guest;
  const playerId = guest ? await signedInPlayerId() : null;
  if (!guest || !playerId) {
    toast.success(`Signed in as ${(await settle.refresh()) ?? "your player"}.`);
    return { ok: true };
  }
  const intent: SwitchIntent = {
    provider: "email",
    stage: "choosing",
    playerId,
    guest,
    progress,
    at: Date.now(),
  };
  if (progress.points === 0 && progress.digs === 0) {
    await announce(await merge(intent, settle.mergeGuest));
    return { ok: true };
  }
  saveIntent(intent);
  openChoice(intent);
  return { ok: true };
}

let settling: Promise<void> | null = null;

/**
 * Settles a link return and a kept switch once per page load, whichever caller comes first, then
 * watches auth changes so a pending switch never outlives the session it was made for.
 */
export function settleOnce(): Promise<void> {
  settling ??= (async () => {
    const settle = activeSettle;
    if (!settle || typeof window === "undefined") return;
    const link = settleAuthReturn(new URL(window.location.href));
    clearAuthReturn();
    if (link?.kind === "conflict") openConflict(link.provider);
    else if (link) await announce(link);
    const kept = await settleSwitch(settle.mergeGuest);
    watchSwitch();
    if (kept?.kind === "choose" || kept?.kind === "unfinished") openChoice(kept.intent);
    else if (kept?.kind === "switched") {
      await announce({ kind: "merged", provider: kept.provider, result: kept.result });
    } else if (kept?.kind === "guest_lost") {
      await settle.refresh();
      toast.error(GUEST_LOST_MESSAGE);
    } else if (kept) await announce(kept);
  })();
  return settling;
}
