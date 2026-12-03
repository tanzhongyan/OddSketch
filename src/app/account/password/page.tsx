"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { notFound, useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { getSupabaseBrowserClient } from "~/features/auth";
import {
  EMAIL_ERROR_COPY,
  passwordProblem,
  sendPasswordReset,
  setPassword,
} from "~/features/auth/email";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { Button } from "~/shared/components/ui/button";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";
import { useTRPC } from "~/trpc/react";

const RESET_SENT = "If that email has a player, a reset link is on its way.";

/** "Choose a password": the page the confirm and reset links return to. */
export default function ChoosePasswordPage() {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const flags = useQuery(trpc.flags.get.queryOptions());
  const [session, setSession] = useState<"checking" | "yes" | "no">("checking");
  const [password, setNewPassword] = useState("");
  const [again, setAgain] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void getSupabaseBrowserClient()
      .auth.getSession()
      .then(({ data }) => {
        if (live) setSession(data.session ? "yes" : "no");
      });
    return () => {
      live = false;
    };
  }, []);

  if (flags.data && flags.data.password_login !== true) notFound();
  if (!flags.data) return null;

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const problem = passwordProblem(password, again);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    const result = await setPassword(password);
    setBusy(false);
    if (!result.ok) {
      setError(EMAIL_ERROR_COPY[result.code]);
      return;
    }
    toast.success("Password saved. You can log in with it now.");
    await queryClient.invalidateQueries();
    router.replace("/");
  };

  const sendNewLink = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await sendPasswordReset(email);
    setBusy(false);
    if (result.ok) setNotice(RESET_SENT);
    else setError(EMAIL_ERROR_COPY[result.code]);
  };

  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-4 p-4">
      <h1 className="m-0 font-heading text-3xl">Choose a password</h1>
      {session === "checking" ? null : session === "yes" ? (
        <form onSubmit={onSubmit} className="flex flex-col gap-3">
          <Label htmlFor="new-password">New password</Label>
          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setNewPassword(e.target.value)}
            className="min-h-11"
          />
          <Label htmlFor="new-password-again">Type it again</Label>
          <Input
            id="new-password-again"
            type="password"
            autoComplete="new-password"
            required
            value={again}
            onChange={(e) => setAgain(e.target.value)}
            className="min-h-11"
          />
          <CrayonButton tone="draw" type="submit" disabled={busy} className="min-h-11">
            Save password
          </CrayonButton>
        </form>
      ) : (
        <form onSubmit={sendNewLink} className="flex flex-col gap-3">
          <p className="m-0 text-pretty">This link has expired or was already used.</p>
          <Label htmlFor="expired-email">Email</Label>
          <Input
            id="expired-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="min-h-11"
          />
          <Button type="submit" variant="outline" disabled={busy} className="min-h-11">
            Send a new link
          </Button>
        </form>
      )}
      {error ? (
        <p role="alert" className="m-0 font-bold text-error">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="m-0 text-pretty">
          {notice}
        </p>
      ) : null}
    </main>
  );
}
