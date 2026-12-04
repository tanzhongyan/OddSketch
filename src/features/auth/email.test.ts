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
