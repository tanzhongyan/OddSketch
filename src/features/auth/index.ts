export {
  type AuthReturn,
  clearAuthReturn,
  ensureGuestSession,
  getAccessToken,
  getSupabaseBrowserClient,
  type LinkProvider,
  type LinkResult,
  linkProvider,
  type MergeGuest,
  type MergeResult,
  readAuthReturn,
  type SignInOutcome,
  signOut,
} from "./client";
export type { GuestProgress, SwitchProvider } from "./switch";
export {
  chooseStay,
  chooseSwitch,
  type SignInSettle,
  type SwitchPlayer,
  signInToast,
  useSwitchDialog,
} from "./switch-store";
export { type SignInState, useSignIn } from "./use-sign-in";
