"use client";

import { type FormEvent, useId, useState } from "react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { Button } from "~/shared/components/ui/button";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";
import {
  EMAIL_ERROR_COPY,
  type EmailErrorCode,
  type EmailResult,
  logInWithPassword,
  resendConfirm,
  sendPasswordReset,
  startEmailSignUp,
} from "./email";

type Tab = "signup" | "login";

const CONFIRM_SENT = "Check your email to confirm.";
const RESET_SENT = "If that email has a player, a reset link is on its way.";

export interface EmailSignInProps {
  /** Logs in; the default signs in with no guest merge. The account menu passes the switch-aware log-in. */
  logIn?: (email: string, password: string) => Promise<EmailResult>;
}

/** "or use email": a small form in place with Sign up and Log in tabs. */
export function EmailSignIn({ logIn = logInWithPassword }: EmailSignInProps) {
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<EmailErrorCode | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reset = (next: Tab) => {
    setTab(next);
    setError(null);
    setNotice(null);
  };

  const finish = (result: EmailResult, onOk: () => void) => {
    setBusy(false);
    if (result.ok) onOk();
    else setError(result.code);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    if (tab === "signup") {
      const result = await startEmailSignUp(email);
      finish(result, () => setNotice(CONFIRM_SENT));
      return;
    }
    const result = await logIn(email, password);
    setBusy(false);
    if (!result.ok) setError(result.code);
  };

  const forgot = async () => {
    setBusy(true);
    setError(null);
    const result = await sendPasswordReset(email);
    finish(result, () => setNotice(RESET_SENT));
  };

  const resend = async () => {
    setBusy(true);
    setError(null);
    const result = await resendConfirm(email);
    finish(result, () => setNotice(CONFIRM_SENT));
  };

  if (!open) {
    return (
      <Button
        type="button"
        variant="link"
        className="min-h-11 justify-start px-0 text-base text-brand-purple-ink"
        onClick={() => setOpen(true)}
      >
        or use email
      </Button>
    );
  }

  const emailId = `${ids}-email`;
  const passwordId = `${ids}-password`;
  const isLogin = tab === "login";

  return (
    <div className="flex w-full flex-col gap-3">
      <div role="tablist" className="flex gap-2">
        {(["signup", "login"] as const).map((id) => (
          <Button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            variant={tab === id ? "default" : "outline"}
            className="min-h-11 flex-1 text-base"
            onClick={() => reset(id)}
          >
            {id === "signup" ? "Sign up" : "Log in"}
          </Button>
        ))}
      </div>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Label htmlFor={emailId}>Email</Label>
        <Input
          id={emailId}
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="min-h-11"
        />
        {isLogin ? (
          <>
            <Label htmlFor={passwordId}>Password</Label>
            <Input
              id={passwordId}
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-11"
            />
          </>
        ) : (
          <p className="m-0 text-sm text-muted-foreground">
            We email you a link to confirm. You set your password after you open it.
          </p>
        )}
        <CrayonButton tone="draw" type="submit" disabled={busy} className="min-h-11">
          {isLogin ? "Log in" : "Sign up"}
        </CrayonButton>
      </form>
      {isLogin ? (
        <Button
          type="button"
          variant="link"
          className="min-h-11 justify-start px-0 text-brand-purple-ink"
          disabled={busy}
          onClick={forgot}
        >
          Forgot password?
        </Button>
      ) : null}
      {error ? (
        <p role="alert" className="m-0 font-bold text-error">
          {EMAIL_ERROR_COPY[error]}
        </p>
      ) : null}
      {error === "not_confirmed" ? (
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          disabled={busy}
          onClick={resend}
        >
          Send the link again
        </Button>
      ) : null}
      {notice ? (
        <p role="status" className="m-0 text-pretty">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
