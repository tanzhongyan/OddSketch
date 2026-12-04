import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  updateUser: vi.fn(),
  signInWithPassword: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  refreshSession: vi.fn(),
  resend: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth }) }));
vi.mock("~/shared/config/env", () => ({
  env: { NEXT_PUBLIC_SUPABASE_URL: "https://p.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "k" },
}));

import {
  logInWithPassword,
  passwordProblem,
  resendConfirm,
  sendPasswordReset,
  setPassword,
  startEmailSignUp,
} from "./email";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("window", {
    location: { origin: "https://a.example", href: "https://a.example/" },
  });
  auth.getSession.mockResolvedValue({
    data: {
      session: {
        access_token: "guest-token",
        refresh_token: "guest-refresh",
        user: { id: "guest-1", is_anonymous: true },
      },
    },
    error: null,
  });
});

describe("startEmailSignUp", () => {
  it("attaches the email to the current guest and returns to the password page", async () => {
    auth.updateUser.mockResolvedValue({ error: null });
    await expect(startEmailSignUp("kim@example.com")).resolves.toEqual({ ok: true });
    expect(auth.updateUser).toHaveBeenCalledWith(
      { email: "kim@example.com" },
      { emailRedirectTo: "https://a.example/account/password" },
    );
  });

  it("maps an email another player already has to email_taken", async () => {
    auth.updateUser.mockResolvedValue({ error: { code: "email_exists" } });
    await expect(startEmailSignUp("kim@example.com")).resolves.toEqual({
      ok: false,
      code: "email_taken",
    });
  });

  it("maps the email send limit to rate_limited", async () => {
    auth.updateUser.mockResolvedValue({ error: { code: "over_email_send_rate_limit" } });
    await expect(startEmailSignUp("kim@example.com")).resolves.toEqual({
      ok: false,
      code: "rate_limited",
    });
  });
});

describe("logInWithPassword", () => {
  it("keeps the guest session before signing in, so the guest merge can run", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: null });
    await expect(logInWithPassword("kim@example.com", "secret1")).resolves.toEqual({
      ok: true,
      guest: { id: "guest-1", accessToken: "guest-token", refreshToken: "guest-refresh" },
    });
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: "kim@example.com",
      password: "secret1",
    });
  });

  it("maps wrong details to bad_login and an unconfirmed email to not_confirmed", async () => {
    auth.signInWithPassword.mockResolvedValueOnce({ error: { code: "invalid_credentials" } });
    await expect(logInWithPassword("kim@example.com", "secret1")).resolves.toEqual({
      ok: false,
      code: "bad_login",
    });
    auth.signInWithPassword.mockResolvedValueOnce({ error: { code: "email_not_confirmed" } });
    await expect(logInWithPassword("kim@example.com", "secret1")).resolves.toEqual({
      ok: false,
      code: "not_confirmed",
    });
  });

  it("rejects a password under 6 characters before calling Supabase", async () => {
    await expect(logInWithPassword("kim@example.com", "12345")).resolves.toEqual({
      ok: false,
      code: "weak_password",
    });
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });
});

describe("sendPasswordReset", () => {
  it("sends the reset link back to the password page", async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    await expect(sendPasswordReset("kim@example.com")).resolves.toEqual({ ok: true });
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("kim@example.com", {
      redirectTo: "https://a.example/account/password",
    });
  });
});

describe("setPassword", () => {
  it("rejects a short password before calling Supabase", async () => {
    await expect(setPassword("12345")).resolves.toEqual({ ok: false, code: "weak_password" });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("sets the password, then refreshes the session so is_anonymous is cleared", async () => {
    auth.updateUser.mockResolvedValue({ error: null });
    auth.refreshSession.mockResolvedValue({ error: null });
    await expect(setPassword("secret1")).resolves.toEqual({ ok: true });
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "secret1" });
    expect(auth.refreshSession).toHaveBeenCalledOnce();
    expect(auth.updateUser.mock.invocationCallOrder[0] ?? 0).toBeLessThan(
      auth.refreshSession.mock.invocationCallOrder[0] ?? 0,
    );
  });
});

describe("resendConfirm", () => {
  it("sends the confirm link again for the email change", async () => {
    auth.resend.mockResolvedValue({ error: null });
    await expect(resendConfirm("kim@example.com")).resolves.toEqual({ ok: true });
    expect(auth.resend).toHaveBeenCalledWith({ type: "email_change", email: "kim@example.com" });
  });
});

describe("passwordProblem", () => {
  it("accepts a password of 6 characters or more that matches its repeat", () => {
    expect(passwordProblem("secret", "secret")).toBeNull();
  });

  it("rejects a password under 6 characters", () => {
    expect(passwordProblem("12345", "12345")).toBe("Use at least 6 characters for your password.");
  });

  it("rejects a repeat that does not match", () => {
    expect(passwordProblem("secret1", "secret2")).toBe("The two passwords do not match.");
  });
});

describe("error mapping across the email calls", () => {
  it("maps a weak password from Supabase to weak_password on sign-up", async () => {
    auth.updateUser.mockResolvedValueOnce({ error: { code: "weak_password" } });
    await expect(startEmailSignUp("kim@example.com")).resolves.toEqual({
      ok: false,
      code: "weak_password",
    });
  });

  it("maps an unknown error code to failed, and an error without a code to failed too", async () => {
    auth.updateUser.mockResolvedValueOnce({ error: { code: "something_new" } });
    await expect(startEmailSignUp("kim@example.com")).resolves.toEqual({
      ok: false,
      code: "failed",
    });
    auth.updateUser.mockResolvedValueOnce({ error: { message: "no code" } });
    await expect(startEmailSignUp("kim@example.com")).resolves.toEqual({
      ok: false,
      code: "failed",
    });
  });

  it("turns a thrown client error into failed instead of letting it reach the page", async () => {
    auth.updateUser.mockRejectedValueOnce(new Error("network down"));
    await expect(startEmailSignUp("kim@example.com")).resolves.toEqual({
      ok: false,
      code: "failed",
    });
  });

  it("maps a log-in that Supabase rate-limits to rate_limited", async () => {
    auth.getSession.mockResolvedValueOnce({ data: { session: null }, error: null });
    auth.signInWithPassword.mockResolvedValueOnce({
      error: { code: "over_request_rate_limit" },
    });
    await expect(logInWithPassword("kim@example.com", "secret1")).resolves.toEqual({
      ok: false,
      code: "rate_limited",
    });
  });

  it("maps an unknown log-in error to failed", async () => {
    auth.signInWithPassword.mockResolvedValueOnce({ error: { code: "user_banned" } });
    await expect(logInWithPassword("kim@example.com", "secret1")).resolves.toEqual({
      ok: false,
      code: "failed",
    });
  });

  it("reports a null guest when the visitor is already a linked player", async () => {
    auth.getSession.mockResolvedValueOnce({
      data: {
        session: {
          access_token: "t",
          refresh_token: "r",
          user: { id: "p1", is_anonymous: false },
        },
      },
      error: null,
    });
    auth.signInWithPassword.mockResolvedValueOnce({ error: null });
    await expect(logInWithPassword("kim@example.com", "secret1")).resolves.toEqual({
      ok: true,
      guest: null,
    });
  });

  it("reports a null guest when there is no session at all", async () => {
    auth.getSession.mockResolvedValueOnce({ data: { session: null }, error: null });
    auth.signInWithPassword.mockResolvedValueOnce({ error: null });
    await expect(logInWithPassword("kim@example.com", "secret1")).resolves.toEqual({
      ok: true,
      guest: null,
    });
  });

  it("turns a thrown log-in into failed", async () => {
    auth.signInWithPassword.mockRejectedValueOnce(new Error("offline"));
    await expect(logInWithPassword("kim@example.com", "secret1")).resolves.toEqual({
      ok: false,
      code: "failed",
    });
  });

  it("maps a reset email that is rate-limited to rate_limited and other errors to failed", async () => {
    auth.resetPasswordForEmail.mockResolvedValueOnce({
      error: { code: "over_email_send_rate_limit" },
    });
    await expect(sendPasswordReset("kim@example.com")).resolves.toEqual({
      ok: false,
      code: "rate_limited",
    });
    auth.resetPasswordForEmail.mockResolvedValueOnce({ error: { code: "smtp_down" } });
    await expect(sendPasswordReset("kim@example.com")).resolves.toEqual({
      ok: false,
      code: "failed",
    });
    auth.resetPasswordForEmail.mockRejectedValueOnce(new Error("offline"));
    await expect(sendPasswordReset("kim@example.com")).resolves.toEqual({
      ok: false,
      code: "failed",
    });
  });

  it("maps a password update error: weak to weak_password, others to failed", async () => {
    auth.updateUser.mockResolvedValueOnce({ error: { code: "weak_password" } });
    await expect(setPassword("secret1")).resolves.toEqual({ ok: false, code: "weak_password" });
    auth.updateUser.mockResolvedValueOnce({ error: { code: "same_password" } });
    await expect(setPassword("secret1")).resolves.toEqual({ ok: false, code: "failed" });
    expect(auth.refreshSession).not.toHaveBeenCalled();
  });

  it("fails when the session refresh after a password change fails", async () => {
    auth.updateUser.mockResolvedValueOnce({ error: null });
    auth.refreshSession.mockResolvedValueOnce({ error: { message: "refresh down" } });
    await expect(setPassword("secret1")).resolves.toEqual({ ok: false, code: "failed" });
  });

  it("turns a thrown password change into failed", async () => {
    auth.updateUser.mockRejectedValueOnce(new Error("offline"));
    await expect(setPassword("secret1")).resolves.toEqual({ ok: false, code: "failed" });
  });

  it("maps a confirm resend that is rate-limited to rate_limited, and other errors to failed", async () => {
    auth.resend.mockResolvedValueOnce({ error: { code: "over_email_send_rate_limit" } });
    await expect(resendConfirm("kim@example.com")).resolves.toEqual({
      ok: false,
      code: "rate_limited",
    });
    auth.resend.mockResolvedValueOnce({ error: { code: "smtp_down" } });
    await expect(resendConfirm("kim@example.com")).resolves.toEqual({
      ok: false,
      code: "failed",
    });
    auth.resend.mockRejectedValueOnce(new Error("offline"));
    await expect(resendConfirm("kim@example.com")).resolves.toEqual({
      ok: false,
      code: "failed",
    });
  });
});
