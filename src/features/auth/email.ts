import { getSupabaseBrowserClient } from "./client";
import { type KeptGuest, keepGuest } from "./switch";

/** The shortest password Supabase accepts for this project (`minimum_password_length`). */
const MIN_PASSWORD_LENGTH = 6;

export type EmailErrorCode =
  | "email_taken"
  | "bad_login"
  | "not_confirmed"
  | "weak_password"
  | "rate_limited"
  | "failed";

export type EmailResult = { ok: true } | { ok: false; code: EmailErrorCode };

/** `guest` is the guest session from before the log-in, or null when there was none. */
export type LogInResult =
  | { ok: true; guest: KeptGuest | null }
  | { ok: false; code: EmailErrorCode };

const RATE_LIMIT_CODES = new Set([
  "over_email_send_rate_limit",
  "over_request_rate_limit",
  "email_rate_limit_exceeded",
]);

const SIGN_UP_CODES: Record<string, EmailErrorCode> = {
  email_exists: "email_taken",
  user_already_exists: "email_taken",
  weak_password: "weak_password",
};

const LOG_IN_CODES: Record<string, EmailErrorCode> = {
  invalid_credentials: "bad_login",
  email_not_confirmed: "not_confirmed",
};

const PASSWORD_CODES: Record<string, EmailErrorCode> = { weak_password: "weak_password" };

/** Maps a Supabase auth error to the app's error code. Unknown codes are `failed`. */
function failure(error: { code?: string }, codes: Record<string, EmailErrorCode>) {
  const code = error.code ?? "";
  const mapped = codes[code] ?? (RATE_LIMIT_CODES.has(code) ? "rate_limited" : "failed");
  return { ok: false as const, code: mapped };
}

/** The copy the player reads for each error code. */
export const EMAIL_ERROR_COPY: Record<EmailErrorCode, string> = {
  email_taken: "That email already has a player. Log in instead.",
  bad_login: "Email or password is wrong.",
  not_confirmed: "Confirm your email first. Send the link again?",
  weak_password: "Use at least 6 characters for your password.",
  rate_limited: "Too many emails. Try again in a few minutes.",
  failed: "Something went wrong. Try again.",
};

/** The password is checked here so a short one never reaches Supabase. */
const tooShort = (password: string) => password.length < MIN_PASSWORD_LENGTH;

/** The sentence to show for a new password and its repeat, or null when both are fine. */
export function passwordProblem(password: string, again: string): string | null {
  if (tooShort(password)) return EMAIL_ERROR_COPY.weak_password;
  if (password !== again) return "The two passwords do not match.";
  return null;
}

/** Where the confirm and reset links return: the page where the player sets a password. */
const passwordPageUrl = () => `${window.location.origin}/account/password`;

/** Attaches an email to the current guest, so the same player id keeps its points and items. */
export async function startEmailSignUp(email: string): Promise<EmailResult> {
  try {
    const { error } = await getSupabaseBrowserClient().auth.updateUser(
      { email },
      { emailRedirectTo: passwordPageUrl() },
    );
    return error ? failure(error, SIGN_UP_CODES) : { ok: true };
  } catch {
    return { ok: false, code: "failed" };
  }
}

/** Signs in with email and password. The guest token is read first, for the guest merge. */
export async function logInWithPassword(email: string, password: string): Promise<LogInResult> {
  if (tooShort(password)) return { ok: false, code: "weak_password" };
  try {
    const guest = await keepGuest();
    const { error } = await getSupabaseBrowserClient().auth.signInWithPassword({ email, password });
    return error ? failure(error, LOG_IN_CODES) : { ok: true, guest };
  } catch {
    return { ok: false, code: "failed" };
  }
}

/** Sends the reset link. The caller shows the same sentence whether or not the email has a player. */
export async function sendPasswordReset(email: string): Promise<EmailResult> {
  try {
    const { error } = await getSupabaseBrowserClient().auth.resetPasswordForEmail(email, {
      redirectTo: passwordPageUrl(),
    });
    return error ? failure(error, {}) : { ok: true };
  } catch {
    return { ok: false, code: "failed" };
  }
}

/**
 * Sets the password on the current session, then refreshes the session. Until the refresh, the
 * old token still says `is_anonymous`, and the server reads that claim.
 */
export async function setPassword(password: string): Promise<EmailResult> {
  if (tooShort(password)) return { ok: false, code: "weak_password" };
  try {
    const client = getSupabaseBrowserClient();
    const { error } = await client.auth.updateUser({ password });
    if (error) return failure(error, PASSWORD_CODES);
    const refreshed = await client.auth.refreshSession();
    return refreshed.error ? { ok: false, code: "failed" } : { ok: true };
  } catch {
    return { ok: false, code: "failed" };
  }
}

/** Sends the confirm link again for an email that is waiting for confirmation. */
export async function resendConfirm(email: string): Promise<EmailResult> {
  try {
    const { error } = await getSupabaseBrowserClient().auth.resend({
      type: "email_change",
      email,
    });
    return error ? failure(error, {}) : { ok: true };
  } catch {
    return { ok: false, code: "failed" };
  }
}
